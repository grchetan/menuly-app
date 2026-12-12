import { describe, it, expect, afterAll, vi } from "vitest";
import { prisma } from "../server/db";
import {
  DEFAULT_ADMIN_ALERT_WHATSAPP_PHONE,
  getAdminAlertWhatsAppPhone,
  formatNewUserRegistrationMessage,
  notifyAdminNewUserRegistration,
} from "../server/whatsapp/sender";
import {
  signupUser,
  verifyUserOtp,
  sendPhoneVerificationOtp,
  verifyPhoneVerificationOtp,
} from "../server/auth/service";
import { handleGoogleAuth } from "../server/auth/google";

describe("Admin WhatsApp Notification on New Client Registration", () => {
  const createdEmails: string[] = [];

  afterAll(async () => {
    for (const email of createdEmails) {
      const user = await prisma.user.findUnique({ where: { email }, select: { id: true } }).catch(() => null);
      if (user) {
        await prisma.loginLog.deleteMany({ where: { userId: user.id } }).catch(() => {});
      }
      await prisma.otpVerification.deleteMany({ where: { email } }).catch(() => {});
      await prisma.pendingRegistration.deleteMany({ where: { email } }).catch(() => {});
      await prisma.user.deleteMany({ where: { email } }).catch(() => {});
    }
  });

  it("defaults owner alert WhatsApp phone to +919179878521", () => {
    expect(DEFAULT_ADMIN_ALERT_WHATSAPP_PHONE).toBe("9179878521");
    expect(getAdminAlertWhatsAppPhone()).toBe("+919179878521");
  });

  it("formats clear NEW_SIGNUP and PHONE_LINKED WhatsApp notification messages", () => {
    const signupMsg = formatNewUserRegistrationMessage({
      event: "NEW_SIGNUP",
      email: "owner@royalspice.in",
      fullName: "Rajesh Verma",
      restaurantName: "Royal Spice Kitchen",
      phone: "9876543210",
      signupMethod: "Email & OTP",
    });
    expect(signupMsg).toContain("NEW CLIENT REGISTERED ON MENULY");
    expect(signupMsg).toContain("Rajesh Verma");
    expect(signupMsg).toContain("Royal Spice Kitchen");
    expect(signupMsg).toContain("owner@royalspice.in");
    expect(signupMsg).toContain("+919876543210");
    expect(signupMsg).toContain("https://wa.me/919876543210");
    expect(signupMsg).toContain("Email & OTP");

    const phoneLinkedMsg = formatNewUserRegistrationMessage({
      event: "PHONE_LINKED",
      email: "googlecafe@menuly.in",
      fullName: "Aman Cafe",
      restaurantName: "Aman Brew Bar",
      phone: "+91 9811223344",
      signupMethod: "WhatsApp Setup (Step 2)",
    });
    expect(phoneLinkedMsg).toContain("CLIENT LINKED WHATSAPP NUMBER");
    expect(phoneLinkedMsg).toContain("Aman Brew Bar");
    expect(phoneLinkedMsg).toContain("+919811223344");
  });

  it("dispatches real WhatsApp alert to +919179878521 via /send-message when Email OTP signup completes", async () => {
    const uniqueEmail = `wa-email-alert-${Date.now()}@testrestaurant.in`;
    createdEmails.push(uniqueEmail);

    const prevRealFlag = process.env["SEND_REAL_WHATSAPP_IN_TESTS"];
    const fetchCalls: Array<{ url: string; body: Record<string, unknown> }> = [];

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const bodyStr = typeof init?.body === "string" ? init.body : "{}";
      fetchCalls.push({ url, body: JSON.parse(bodyStr) });
      return new Response(JSON.stringify({ success: true, messageId: "mock-msg-id-1" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    try {
      process.env["SEND_REAL_WHATSAPP_IN_TESTS"] = "true";

      const signupRes = await signupUser({
        email: uniqueEmail,
        password: "Password123!",
        fullName: "Karan Mehta",
        restaurantName: "Karan Chai Point",
      });
      expect(signupRes.success).toBe(true);
      const otp = signupRes.data?.devOtp;
      expect(otp).toHaveLength(6);

      // Pending signup alone should NOT fire owner alert before verification
      expect(fetchCalls.filter((c) => c.url.endsWith("/send-message"))).toHaveLength(0);

      const verifyRes = await verifyUserOtp({
        email: uniqueEmail,
        otp: otp!,
        type: "SIGNUP",
      });
      expect(verifyRes.success).toBe(true);

      const alertCalls = fetchCalls.filter((c) => c.url.endsWith("/send-message"));
      expect(alertCalls).toHaveLength(1);
      expect(alertCalls[0]!.body["phone"]).toBe("+919179878521");
      expect(String(alertCalls[0]!.body["text"])).toContain("NEW CLIENT REGISTERED ON MENULY");
      expect(String(alertCalls[0]!.body["text"])).toContain("Karan Chai Point");
      expect(String(alertCalls[0]!.body["text"])).toContain(uniqueEmail);
    } finally {
      fetchSpy.mockRestore();
      if (prevRealFlag === undefined) {
        delete process.env["SEND_REAL_WHATSAPP_IN_TESTS"];
      } else {
        process.env["SEND_REAL_WHATSAPP_IN_TESTS"] = prevRealFlag;
      }
    }
  });

  it("alerts owner on new Google signup and again once client verifies WhatsApp in Step 2 (but not on returning Google logins)", async () => {
    const uniqueEmail = `wa-google-alert-${Date.now()}@testrestaurant.in`;
    const uniquePhone = `98${String(Date.now()).slice(-8)}`;
    createdEmails.push(uniqueEmail);

    const prevRealFlag = process.env["SEND_REAL_WHATSAPP_IN_TESTS"];
    const fetchCalls: Array<{ url: string; body: Record<string, unknown> }> = [];

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const bodyStr = typeof init?.body === "string" ? init.body : "{}";
      fetchCalls.push({ url, body: JSON.parse(bodyStr) });
      return new Response(JSON.stringify({ success: true, messageId: "mock-msg-id-2" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    try {
      process.env["SEND_REAL_WHATSAPP_IN_TESTS"] = "true";

      // 1. Brand-new Google signup -> notifies +919179878521
      const firstGoogle = await handleGoogleAuth({
        googleUser: { email: uniqueEmail, fullName: "Neha Bistro Owner", emailVerified: true },
      });
      expect(firstGoogle.success).toBe(true);
      expect(firstGoogle.data?.isNewUser).toBe(true);

      let msgCalls = fetchCalls.filter((c) => c.url.endsWith("/send-message"));
      expect(msgCalls).toHaveLength(1);
      expect(msgCalls[0]!.body["phone"]).toBe("+919179878521");
      expect(String(msgCalls[0]!.body["text"])).toContain("Google One-Click");

      // 2. Returning Google login -> does NOT resend registration alert
      const returningGoogle = await handleGoogleAuth({
        googleUser: { email: uniqueEmail, fullName: "Neha Bistro Owner", emailVerified: true },
      });
      expect(returningGoogle.success).toBe(true);
      expect(returningGoogle.data?.isNewUser).toBe(false);
      msgCalls = fetchCalls.filter((c) => c.url.endsWith("/send-message"));
      expect(msgCalls).toHaveLength(1);

      // 3. Step 2 WhatsApp verification -> sends PHONE_LINKED update to +919179878521 with client WhatsApp & cafe name
      const phoneOtpRes = await sendPhoneVerificationOtp({ email: uniqueEmail, phone: uniquePhone });
      expect(phoneOtpRes.success).toBe(true);

      const verifyPhoneRes = await verifyPhoneVerificationOtp({
        email: uniqueEmail,
        phone: uniquePhone,
        otp: phoneOtpRes.data!.devOtp!,
        restaurantName: "Neha Artisanal Cafe",
      });
      expect(verifyPhoneRes.success).toBe(true);

      msgCalls = fetchCalls.filter((c) => c.url.endsWith("/send-message"));
      expect(msgCalls).toHaveLength(2);
      expect(String(msgCalls[1]!.body["text"])).toContain("CLIENT LINKED WHATSAPP NUMBER");
      expect(String(msgCalls[1]!.body["text"])).toContain("Neha Artisanal Cafe");
      expect(String(msgCalls[1]!.body["text"])).toContain(`+91${uniquePhone}`);
    } finally {
      fetchSpy.mockRestore();
      if (prevRealFlag === undefined) {
        delete process.env["SEND_REAL_WHATSAPP_IN_TESTS"];
      } else {
        process.env["SEND_REAL_WHATSAPP_IN_TESTS"] = prevRealFlag;
      }
    }
  });

  it("handles direct admin notification safely in test environment", async () => {
    const res = await notifyAdminNewUserRegistration({
      email: "safe@test.local",
      fullName: "Test Owner",
      signupMethod: "Email & OTP",
    });
    expect(res.success).toBe(true);
    expect(res.phone).toBe("+919179878521");
  });
});
