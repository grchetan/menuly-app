/**
 * Menuly WhatsApp OTP & Admin Notification Client
 * Dispatches verification OTPs and live owner alerts via the Menuly WhatsApp Gateway (Baileys).
 * Includes strict safety guards to prevent dispatching test messages to random numbers during automated tests.
 */

export interface SendWhatsAppResult {
  success: boolean;
  messageId?: string | undefined;
  phone?: string | undefined;
  error?: string | undefined;
}

export type SendWhatsAppOtpResult = SendWhatsAppResult;

/**
 * Owner's dedicated WhatsApp number for live testing & new client registration alerts:
 * 9179878521 (+91 9179878521).
 */
export const PRIMARY_TEST_WHATSAPP_PHONE = "9179878521";
export const DEFAULT_ADMIN_ALERT_WHATSAPP_PHONE = "9179878521";

function normalizeWhatsAppPhone(phone: string): string | null {
  if (!phone || typeof phone !== "string") return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10) return null;
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `+91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  return `+${digits.slice(-12)}`;
}

export function getAdminAlertWhatsAppPhone(): string {
  const configured = process.env["ADMIN_ALERT_WHATSAPP_PHONE"]?.trim();
  return normalizeWhatsAppPhone(configured || DEFAULT_ADMIN_ALERT_WHATSAPP_PHONE) || `+91${DEFAULT_ADMIN_ALERT_WHATSAPP_PHONE}`;
}

/**
 * Checks whether a phone number is in the authorized test whitelist
 */
export function isAuthorizedTestPhone(phone: string): boolean {
  if (!phone || typeof phone !== "string") return false;
  const digits = phone.replace(/\D/g, "");
  const last10 = digits.slice(-10);

  // Check hardcoded primary owner test / alert number
  if (last10 === PRIMARY_TEST_WHATSAPP_PHONE || last10 === DEFAULT_ADMIN_ALERT_WHATSAPP_PHONE) {
    return true;
  }

  // Check additional test/admin numbers from environment variables
  const envPhones = [process.env["TEST_WHATSAPP_PHONE"], process.env["ADMIN_ALERT_WHATSAPP_PHONE"]]
    .filter(Boolean)
    .join(",");
  if (envPhones) {
    const list = envPhones.split(",").map((p) => p.replace(/\D/g, "").slice(-10));
    if (list.includes(last10)) {
      return true;
    }
  }

  return false;
}

async function postToWhatsAppGateway(options: {
  endpoint: "/send-otp" | "/send-message";
  recipientPhone: string;
  body: Record<string, unknown>;
  logLabel: string;
  sandboxSummary?: string;
  timeoutMs?: number;
}): Promise<SendWhatsAppResult> {
  const formattedPhone = normalizeWhatsAppPhone(options.recipientPhone);
  if (!formattedPhone) {
    return { success: false, error: "Invalid phone number provided" };
  }

  // 1. AUTOMATED TEST SUITE SAFETY GUARD (Vitest / CI)
  const isAutomatedTest = Boolean(process.env["VITEST"] || process.env["NODE_ENV"] === "test");
  if (isAutomatedTest && process.env["SEND_REAL_WHATSAPP_IN_TESTS"] !== "true") {
    return {
      success: true,
      messageId: `vitest-simulated-${Date.now()}`,
      phone: formattedPhone,
    };
  }

  // 2. OPTIONAL TEST SANDBOX RESTRICTION GUARD
  // Even when WHATSAPP_RESTRICT_TO_TEST="true", owner alert / authorized test numbers remain allowed.
  const restrictToTest = process.env["WHATSAPP_RESTRICT_TO_TEST"] === "true";
  const isAdminRecipient = formattedPhone === getAdminAlertWhatsAppPhone();
  if (restrictToTest && !isAdminRecipient && !isAuthorizedTestPhone(formattedPhone)) {
    console.log("================================================================");
    console.log(`📱 [${options.logLabel} — SAFETY GUARD ACTIVE]`);
    console.log(`Recipient:   ${formattedPhone} (SIMULATED — Not in test whitelist)`);
    if (options.sandboxSummary) console.log(options.sandboxSummary);
    console.log(`ℹ️ Real WhatsApp dispatch restricted to authorized number: +91 ${PRIMARY_TEST_WHATSAPP_PHONE}`);
    console.log("================================================================");
    return {
      success: true,
      messageId: `sandbox-simulated-${Date.now()}`,
      phone: formattedPhone,
    };
  }

  // 3. LIVE GATEWAY DISPATCH
  console.log(`[WhatsApp Dispatch] ${options.logLabel} -> ${formattedPhone}`);

  const botUrl = (process.env["WHATSAPP_BOT_URL"] || "https://menuly-whatsapp-bot.onrender.com").replace(/\/$/, "");
  const apiKey = process.env["WHATSAPP_BOT_SECRET"] || "menuly-whatsapp-secret-2026";

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), options.timeoutMs ?? 15000);

  try {
    const res = await fetch(`${botUrl}${options.endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify(options.body),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;

    if (!res.ok || !data["success"]) {
      return {
        success: false,
        error: String(data["error"] || `WhatsApp Gateway returned HTTP ${res.status}`),
      };
    }

    return {
      success: true,
      ...(typeof data["messageId"] === "string" ? { messageId: data["messageId"] } : {}),
      phone: formattedPhone,
    };
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.warn(`[WhatsApp Dispatch Warning] Failed to reach bot at ${botUrl}${options.endpoint}:`, errorMsg);
    return {
      success: false,
      error: errorMsg,
    };
  }
}

export async function sendWhatsAppOtp(
  phone: string,
  otp: string,
  type: "SIGNUP" | "PASSWORD_RESET" | "LOGIN" = "SIGNUP"
): Promise<SendWhatsAppResult> {
  const formattedPhone = normalizeWhatsAppPhone(phone);
  if (!formattedPhone) {
    return { success: false, error: "Invalid phone number provided" };
  }

  return postToWhatsAppGateway({
    endpoint: "/send-otp",
    recipientPhone: formattedPhone,
    body: { phone: formattedPhone, otp, type },
    logLabel: `MENULY WHATSAPP OTP (${type})`,
    sandboxSummary: `Type:        ${type}\n🔑 OTP:      >>> ${otp} <<<`,
    timeoutMs: 20000,
  });
}

export async function sendWhatsAppMessage(phone: string, text: string): Promise<SendWhatsAppResult> {
  const formattedPhone = normalizeWhatsAppPhone(phone);
  if (!formattedPhone) {
    return { success: false, error: "Invalid phone number provided" };
  }
  const cleanText = typeof text === "string" ? text.trim().slice(0, 2500) : "";
  if (!cleanText) {
    return { success: false, error: "Message text cannot be empty" };
  }

  return postToWhatsAppGateway({
    endpoint: "/send-message",
    recipientPhone: formattedPhone,
    body: { phone: formattedPhone, text: cleanText },
    logLabel: "MENULY WHATSAPP MESSAGE",
    sandboxSummary: `Message:     ${cleanText.slice(0, 120)}...`,
    timeoutMs: 20000,
  });
}

export interface NewUserRegistrationAlertParams {
  event?: "NEW_SIGNUP" | "PHONE_LINKED";
  email: string;
  fullName?: string | null | undefined;
  restaurantName?: string | null | undefined;
  phone?: string | null | undefined;
  signupMethod: string;
}

export function formatNewUserRegistrationMessage(params: NewUserRegistrationAlertParams): string {
  const isPhoneLinked = params.event === "PHONE_LINKED";
  const ownerName = params.fullName?.trim() || "Not provided";
  const cafeName = params.restaurantName?.trim() || "Pending setup";
  const cleanEmail = params.email.trim();
  const normalizedClientPhone = params.phone ? normalizeWhatsAppPhone(params.phone) : null;
  const phoneDisplay = normalizedClientPhone || "Pending Step 2 (WhatsApp Link)";
  const waDigits = normalizedClientPhone ? normalizedClientPhone.replace(/\D/g, "") : "";
  const waLine = waDigits ? `💬 *Quick Chat:* https://wa.me/${waDigits}` : "";

  const istTime = new Date().toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  const headerTitle = isPhoneLinked
    ? "📲 *CLIENT LINKED WHATSAPP NUMBER!*"
    : "🎉 *NEW CLIENT REGISTERED ON MENULY!*";
  const footerNote = isPhoneLinked
    ? "_Menuly Client Onboarding Update_"
    : "_Menuly Live Client Registration Alert_";

  const lines = [
    headerTitle,
    "────────────────────────",
    `👤 *Owner:* ${ownerName}`,
    `🏪 *Cafe / Restaurant:* ${cafeName}`,
    `📧 *Email:* ${cleanEmail}`,
    `📱 *WhatsApp / Phone:* ${phoneDisplay}`,
    `🔐 *Method:* ${params.signupMethod}`,
    `🕒 *Time (IST):* ${istTime}`,
    ...(waLine ? [waLine] : []),
    "🔗 *Admin Panel:* https://www.menulyindia.online/admin",
    "────────────────────────",
    footerNote,
  ];

  return lines.join("\n");
}

/**
 * Notifies platform owner on WhatsApp (9179878521 by default) when a new client registers.
 * Never throws so registration & login flows remain resilient if WhatsApp gateway is sleeping.
 */
export async function notifyAdminNewUserRegistration(
  params: NewUserRegistrationAlertParams
): Promise<SendWhatsAppResult> {
  if (process.env["ADMIN_ALERT_WHATSAPP_ENABLED"] === "false") {
    return { success: true, messageId: "admin-alerts-disabled" };
  }

  try {
    const adminPhone = getAdminAlertWhatsAppPhone();
    const message = formatNewUserRegistrationMessage(params);
    const result = await sendWhatsAppMessage(adminPhone, message);
    if (!result.success) {
      console.warn(`[Admin WhatsApp Alert Warning] Could not notify ${adminPhone}:`, result.error);
    }
    return result;
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.warn("[Admin WhatsApp Alert Warning] Unexpected error:", errorMsg);
    return { success: false, error: errorMsg };
  }
}
