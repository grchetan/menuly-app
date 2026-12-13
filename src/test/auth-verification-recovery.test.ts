import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "../server/db";
import { userStore } from "../server/auth/store";
import { signAccessToken, verifyAccessToken } from "../server/auth/security";
import {
  signupUser,
  verifyUserOtp,
  loginUser,
  sendPhoneVerificationOtp,
  verifyPhoneVerificationOtp,
  getCurrentUser,
} from "../server/auth/service";
import { handleGoogleAuth } from "../server/auth/google";
import { handleApiRoute } from "../server/router";

describe("Complete Email & Mobile Verification, Google Linking & App Access Guard", () => {
  const emailFirst = `vitest-verify-flow-${Date.now()}@example.com`;
  const googleOnlyEmail = `vitest-google-new-${Date.now()}@example.com`;
  const adminStatusEmail = `vitest-admin-verify-${Date.now()}@example.com`;
  let adminToken = "";
  let adminCheckUserId = "";

  beforeAll(async () => {
    adminToken = signAccessToken({
      userId: "usr-superadmin-verify-test",
      email: "menulyofficial@gmail.com",
      role: "SUPER_ADMIN",
      fullName: "Master Admin",
    });

    const u = await prisma.user.create({
      data: {
        email: adminStatusEmail,
        passwordHash: "vitest_placeholder_hash",
        fullName: "Half Verified User",
        restaurantName: "Status Test Cafe",
        isVerified: true,
        emailVerified: true,
        phoneVerified: false,
        phone: null,
        role: "RESTAURANT_OWNER",
      },
    });
    adminCheckUserId = u.id;
  });

  afterAll(async () => {
    for (const email of [emailFirst, googleOnlyEmail, adminStatusEmail]) {
      const su = await userStore.findByEmail(email);
      if (su) await userStore.purge(su.id);

      const dbUsers = await prisma.user.findMany({ where: { email }, select: { id: true } });
      for (const u of dbUsers) {
        const rests = await prisma.restaurant.findMany({ where: { ownerId: u.id }, select: { id: true } });
        for (const r of rests) {
          await prisma.menuItem.deleteMany({ where: { restaurantId: r.id } }).catch(() => {});
          await prisma.category.deleteMany({ where: { restaurantId: r.id } }).catch(() => {});
          await prisma.restaurant.delete({ where: { id: r.id } }).catch(() => {});
        }
        await prisma.session.deleteMany({ where: { userId: u.id } }).catch(() => {});
        await prisma.loginLog.deleteMany({ where: { userId: u.id } }).catch(() => {});
        await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
      }
      await prisma.otpVerification.deleteMany({ where: { email } }).catch(() => {});
      await prisma.pendingRegistration.deleteMany({ where: { email } }).catch(() => {});
    }
  });

  it("forces Google & Email returning users with verified email + unverified mobile directly to phone setup, blocks dashboard API, then unlocks after WhatsApp OTP", async () => {
    // 1. Register via Email + OTP (Step 1) and verify Email ONLY
    const signupRes = await signupUser({
      email: emailFirst,
      password: "Password123!",
      fullName: "Priya Cafe",
      restaurantName: "Priya Coffee House",
      clientIp: "10.0.1.10",
    });
    expect(signupRes.success).toBe(true);

    const emailVerifyRes = await verifyUserOtp({
      email: emailFirst,
      otp: signupRes.data!.devOtp!,
      type: "SIGNUP",
      clientIp: "10.0.1.10",
    });
    expect(emailVerifyRes.success).toBe(true);
    expect(emailVerifyRes.data?.needsPhone).toBe(true);
    expect(emailVerifyRes.data?.requiresPhoneVerification).toBe(true);
    expect(emailVerifyRes.data?.user?.emailVerified).toBe(true);
    expect(emailVerifyRes.data?.user?.phoneVerified).toBe(false);

    const step1Token = emailVerifyRes.data!.token!;
    const step1Payload = verifyAccessToken(step1Token);
    expect(step1Payload?.tokenType).toBe("onboarding");
    const originalUserId = emailVerifyRes.data!.user!.id;

    // App access via /api/auth/me reports requiresPhoneVerification = true
    const meStep1 = await getCurrentUser(step1Token);
    expect(meStep1.success).toBe(true);
    expect(meStep1.data?.requiresPhoneVerification).toBe(true);
    expect(meStep1.data?.verificationComplete).toBe(false);

    // 2. User closes tab and returns later with "Continue with Google" using the SAME email
    const googleReturnRes = await handleGoogleAuth({
      googleUser: {
        email: emailFirst,
        fullName: "Priya Cafe",
        emailVerified: true,
      },
      clientIp: "10.0.1.11",
    });
    expect(googleReturnRes.success).toBe(true);
    expect(googleReturnRes.status).toBe(200);
    // Must NOT create duplicate account and must redirect to phone verification
    expect(googleReturnRes.data?.user?.id).toBe(originalUserId);
    expect(googleReturnRes.data?.isNewUser).toBe(false);
    expect(googleReturnRes.data?.needsPhone).toBe(true);
    expect(googleReturnRes.data?.requiresPhoneVerification).toBe(true);
    expect(googleReturnRes.data?.verificationComplete).toBe(false);
    expect(verifyAccessToken(googleReturnRes.data!.token!)?.tokenType).toBe("onboarding");

    // 3. Returning via Email + Password login while mobile is unverified also triggers Step 2
    const passwordReturnLogin = await loginUser({
      email: emailFirst,
      password: "Password123!",
      clientIp: "10.0.1.12",
    });
    expect(passwordReturnLogin.success).toBe(true);
    expect(passwordReturnLogin.data?.needsPhone).toBe(true);
    expect(passwordReturnLogin.data?.requiresPhoneVerification).toBe(true);
    expect(passwordReturnLogin.data?.verificationComplete).toBe(false);

    // 4. Complete WhatsApp OTP verification (Step 2)
    const sendPhoneRes = await sendPhoneVerificationOtp({
      email: emailFirst,
      phone: "9876511223",
      clientIp: "10.0.1.13",
    });
    expect(sendPhoneRes.success).toBe(true);

    const verifyPhoneRes = await verifyPhoneVerificationOtp({
      email: emailFirst,
      phone: "9876511223",
      otp: sendPhoneRes.data!.devOtp!,
      restaurantName: "Priya Coffee House",
    });
    expect(verifyPhoneRes.success).toBe(true);
    const fullToken = verifyPhoneRes.data!.token!;
    expect(verifyAccessToken(fullToken)?.tokenType).toBe("session");

    // 5. After logout, logging back in with Google grants direct access with no extra verification
    const googleAfterComplete = await handleGoogleAuth({
      googleUser: {
        email: emailFirst,
        fullName: "Priya Cafe",
        emailVerified: true,
      },
      clientIp: "10.0.1.14",
    });
    expect(googleAfterComplete.success).toBe(true);
    expect(googleAfterComplete.data?.needsPhone).toBe(false);
    expect(googleAfterComplete.data?.requiresPhoneVerification).toBe(false);
    expect(googleAfterComplete.data?.verificationComplete).toBe(true);
    expect(verifyAccessToken(googleAfterComplete.data!.token!)?.tokenType).toBe("session");
  });

  it("rejects untrusted unverified Google emails and enforces mobile verification for brand-new Google signups", async () => {
    const unverifiedGoogle = await handleGoogleAuth({
      googleUser: {
        email: googleOnlyEmail,
        fullName: "Unverified Google User",
        emailVerified: false,
      },
      clientIp: "10.0.1.20",
    });
    expect(unverifiedGoogle.success).toBe(false);
    expect(unverifiedGoogle.status).toBe(403);

    const trustedNewGoogle = await handleGoogleAuth({
      googleUser: {
        email: googleOnlyEmail,
        fullName: "Verified Google User",
        emailVerified: true,
      },
      clientIp: "10.0.1.21",
    });
    expect(trustedNewGoogle.success).toBe(true);
    expect(trustedNewGoogle.data?.isNewUser).toBe(true);
    expect(trustedNewGoogle.data?.needsPhone).toBe(true);
    expect(trustedNewGoogle.data?.requiresPhoneVerification).toBe(true);
    expect(trustedNewGoogle.data?.user?.emailVerified).toBe(true);
    expect(trustedNewGoogle.data?.user?.phoneVerified).toBe(false);
  });

  it("reports independent emailVerified and phoneVerified states in Admin /api/admin/users and blocks unverified owner API access", async () => {
    // Before mobile verification: Admin sees Email Verified + Mobile Pending
    const adminRes1 = await handleApiRoute(
      new Request("http://localhost/api/admin/users", {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    );
    const adminBody1 = await adminRes1!.json();
    const record1 = (adminBody1.users as any[]).find((u) => u.id === adminCheckUserId);
    expect(record1).toBeDefined();
    expect(record1.emailVerified).toBe(true);
    expect(record1.phoneVerified).toBe(false);

    // Owner with unverified mobile cannot access protected /api/restaurant/my-menu API
    const unverifiedOwnerToken = signAccessToken({
      userId: adminCheckUserId,
      email: adminStatusEmail,
      role: "RESTAURANT_OWNER",
      fullName: "Half Verified User",
      tokenType: "session",
    });
    const blockedMenuRes = await handleApiRoute(
      new Request("http://localhost/api/restaurant/my-menu", {
        headers: { Authorization: `Bearer ${unverifiedOwnerToken}` },
      })
    );
    expect(blockedMenuRes?.status).toBe(403);
    const blockedBody = await blockedMenuRes!.json();
    expect(blockedBody.code).toBe("PHONE_VERIFICATION_REQUIRED");

    // Verify phone in DB -> Admin updates to Email Verified + Mobile Verified and API access unlocks
    await prisma.user.update({
      where: { id: adminCheckUserId },
      data: { phone: "+919876599887", phoneVerified: true },
    });

    const adminRes2 = await handleApiRoute(
      new Request("http://localhost/api/admin/users", {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    );
    const adminBody2 = await adminRes2!.json();
    const record2 = (adminBody2.users as any[]).find((u) => u.id === adminCheckUserId);
    expect(record2.emailVerified).toBe(true);
    expect(record2.phoneVerified).toBe(true);

    const allowedMenuRes = await handleApiRoute(
      new Request("http://localhost/api/restaurant/my-menu", {
        headers: { Authorization: `Bearer ${unverifiedOwnerToken}` },
      })
    );
    expect(allowedMenuRes?.status).toBe(200);
  });
});
