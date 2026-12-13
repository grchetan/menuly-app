import crypto from "crypto";
import { userStore, pendingRegistrationStore } from "./store";
import {
  hashPassword,
  signAccessToken,
  generateRefreshToken,
  type TokenPayload,
} from "./security";
import { checkRateLimit, AuthRateLimits } from "./rate-limiter";
import { notifyAdminNewUserRegistration } from "../whatsapp/sender";
import { prisma } from "../db";
import { invalidatePublicMenuCache, invalidateUserRestaurantCache } from "../restaurant/service";
import { invalidateSitemapCache } from "../seo/sitemap";

export interface GoogleUserPayload {
  email: string;
  fullName?: string | null;
  sub?: string | null;
  picture?: string | null;
  emailVerified?: boolean;
}

export interface GoogleAuthResult {
  success: boolean;
  status: number;
  message?: string;
  error?: string;
  data?: {
    user?: {
      id: string;
      email: string;
      role: string;
      fullName: string | null;
      restaurantName?: string | null;
      phone?: string | null;
      emailVerified?: boolean;
      phoneVerified?: boolean;
    };
    token?: string;
    refreshToken?: string;
    isNewUser?: boolean;
    needsPhone?: boolean;
    requiresPhoneVerification?: boolean;
    verificationComplete?: boolean;
  };
}

/**
 * Returns public Google OAuth client configuration for the frontend
 */
export function getGoogleAuthConfig() {
  const clientId =
    process.env["GOOGLE_CLIENT_ID"] ||
    process.env["VITE_GOOGLE_CLIENT_ID"] ||
    "";
  const clientSecret = process.env["GOOGLE_CLIENT_SECRET"] || "";
  return {
    configured: Boolean(clientId && clientId.trim()),
    clientId: clientId.trim() || null,
    redirectReady: Boolean(clientId && clientId.trim() && clientSecret && clientSecret.trim()),
  };
}

/**
 * Verifies a Google ID Token using Google's official tokeninfo endpoint
 */
export async function verifyGoogleIdToken(
  idToken: string
): Promise<GoogleUserPayload | null> {
  if (!idToken || typeof idToken !== "string") return null;

  try {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken.trim())}`,
      { method: "GET" }
    );

    if (!res.ok) {
      console.warn("[Google Auth] Tokeninfo verification failed with status:", res.status);
      return null;
    }

    const payload = (await res.json()) as {
      iss?: string;
      sub?: string;
      aud?: string;
      email?: string;
      email_verified?: boolean | string;
      name?: string;
      picture?: string;
    };

    // Verify token issuer is Google
    const validIssuers = ["accounts.google.com", "https://accounts.google.com"];
    if (!payload.iss || !validIssuers.includes(payload.iss)) {
      console.warn("[Google Auth] Invalid issuer:", payload.iss);
      return null;
    }

    // Verify audience if GOOGLE_CLIENT_ID is configured
    const expectedClientId =
      process.env["GOOGLE_CLIENT_ID"] || process.env["VITE_GOOGLE_CLIENT_ID"];
    if (expectedClientId && payload.aud && payload.aud !== expectedClientId.trim()) {
      console.warn("[Google Auth] Client ID audience mismatch:", {
        received: payload.aud,
        expected: expectedClientId,
      });
      return null;
    }

    // Verify email was verified by Google
    const isVerified =
      payload.email_verified === true || payload.email_verified === "true";
    if (!payload.email || !isVerified) {
      console.warn("[Google Auth] Unverified Google email:", payload.email);
      return null;
    }

    return {
      email: payload.email,
      fullName: payload.name || null,
      sub: payload.sub || null,
      picture: payload.picture || null,
      emailVerified: true,
    };
  } catch (err) {
    console.error("[Google Auth Error] Failed to verify ID token:", err);
    return null;
  }
}

/**
 * Exchanges Google OAuth Authorization Code for tokens and user details
 */
export async function exchangeGoogleAuthCode(params: {
  code: string;
  redirectUri: string;
}): Promise<GoogleUserPayload | null> {
  const { code, redirectUri } = params;
  const clientId =
    process.env["GOOGLE_CLIENT_ID"] || process.env["VITE_GOOGLE_CLIENT_ID"];
  const clientSecret = process.env["GOOGLE_CLIENT_SECRET"];

  if (!clientId || !clientSecret) {
    console.warn("[Google Auth] OAuth code exchange requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.");
    return null;
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId.trim(),
        client_secret: clientSecret.trim(),
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }).toString(),
    });

    if (!tokenRes.ok) {
      console.warn("[Google Auth] Code exchange failed with status:", tokenRes.status);
      return null;
    }

    const tokenData = (await tokenRes.json()) as {
      access_token?: string;
      id_token?: string;
    };

    if (tokenData.id_token) {
      return verifyGoogleIdToken(tokenData.id_token);
    }

    if (tokenData.access_token) {
      const userRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      if (userRes.ok) {
        const userInfo = (await userRes.json()) as {
          email?: string;
          email_verified?: boolean;
          name?: string;
          sub?: string;
          picture?: string;
        };
        if (userInfo.email && userInfo.email_verified === true) {
          return {
            email: userInfo.email,
            fullName: userInfo.name || null,
            sub: userInfo.sub || null,
            picture: userInfo.picture || null,
            emailVerified: true,
          };
        }
        if (userInfo.email && userInfo.email_verified !== true) {
          console.warn("[Google Auth] Unverified Google userinfo email:", userInfo.email);
        }
      }
    }

    return null;
  } catch (err) {
    console.error("[Google Auth Error] Code exchange exception:", err);
    return null;
  }
}

/**
 * Core Google One-Click Authentication Handler
 * - If email exists in database -> Logs user into existing account.
 * - If email is new -> Creates new account with verified status & logs user in.
 */
export async function handleGoogleAuth(params: {
  googleUser: GoogleUserPayload;
  clientIp?: string;
  userAgent?: string | undefined;
}): Promise<GoogleAuthResult> {
  const { googleUser, clientIp = "global", userAgent } = params;
  const rawEmail = googleUser.email?.trim().toLowerCase();

  if (!rawEmail || !rawEmail.includes("@")) {
    return {
      success: false,
      status: 400,
      error: "Google account did not provide a valid email address.",
    };
  }

  // Strictly require Google's cryptographic email_verified confirmation
  if (!googleUser.emailVerified) {
    return {
      success: false,
      status: 403,
      error: "Your Google email address is not verified by Google. Please verify your email or sign up using Email OTP.",
    };
  }

  // Rate limiting per IP to avoid abuse
  const rate = checkRateLimit(`google-auth:${clientIp}`, AuthRateLimits.LOGIN);
  if (!rate.allowed) {
    return {
      success: false,
      status: 429,
      error: `Too many sign-in attempts. Please wait ${rate.resetInSeconds} seconds.`,
    };
  }

  // 1. Check if user already exists in database
  let user = await userStore.findByEmail(rawEmail);

  if (user) {
    // Check if account has been suspended / banned (remains strictly blocked)
    if (user.isBanned) {
      return {
        success: false,
        status: 403,
        error:
          user.banReason ||
          "Your account has been suspended by Menuly Administration.",
      };
    }

    // If account was soft-deleted (moved to Trash), purge the old trashed record so the user
    // can cleanly re-register fresh with Google without getting blocked.
    if (user.deletedAt) {
      if (Boolean(process.env["DATABASE_URL"])) {
        try {
          const oldRests = await prisma.restaurant.findMany({
            where: { ownerId: user.id },
            select: { slug: true },
          });
          for (const r of oldRests) {
            invalidatePublicMenuCache(r.slug);
          }
          invalidateUserRestaurantCache(user.id);
        } catch {
          // Non-fatal cache cleanup
        }
      }
      await userStore.purge(user.id);
      invalidateSitemapCache();
      user = null;
    }
  }

  if (user) {
    // Google confirmed this email is verified; ensure DB emailVerified/isVerified stay true
    const updatePatch: Partial<{
      isVerified: boolean;
      emailVerified: boolean;
      fullName: string | null;
      restaurantName: string | null;
    }> = {};
    if (!user.isVerified || !user.emailVerified) {
      updatePatch.isVerified = true;
      updatePatch.emailVerified = true;
    }
    // If existing user has no fullName and Google provides one, update it
    if (!user.fullName && googleUser.fullName) {
      updatePatch.fullName = googleUser.fullName.trim();
    }

    // Inherit any pending registration restaurantName if existing account didn't have one
    const pending = await pendingRegistrationStore.findByEmail(rawEmail).catch(() => null);
    if (!user.restaurantName && pending?.restaurantName) {
      updatePatch.restaurantName = pending.restaurantName;
    }

    if (Object.keys(updatePatch).length > 0) {
      const updated = await userStore.update(user.id, updatePatch);
      if (updated) user = updated;
    }

    // Clean up any leftover pending registration for this email
    if (pending) {
      await pendingRegistrationStore.delete(rawEmail).catch(() => {});
    }

    const isPhoneVerified = Boolean(user.phoneVerified && user.phone && user.phone.trim());
    const needsPhone = !isPhoneVerified;

    const payload: TokenPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
      fullName: user.fullName,
      phone: user.phone,
      emailVerified: true,
      phoneVerified: isPhoneVerified,
      tokenType: needsPhone ? "onboarding" : "session",
    };

    const token = signAccessToken(payload);
    const { token: refreshToken } = generateRefreshToken();

    await userStore.recordLogin({
      userId: user.id,
      email: user.email,
      method: "GOOGLE",
      clientIp,
      userAgent,
    });

    return {
      success: true,
      status: 200,
      message: needsPhone
        ? "Email verified! Please verify your WhatsApp mobile number to continue."
        : `Welcome back, ${user.fullName || "User"}! Signed in with Google.`,
      data: {
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
          fullName: user.fullName,
          restaurantName: user.restaurantName ?? null,
          phone: user.phone,
          emailVerified: true,
          phoneVerified: isPhoneVerified,
        },
        token,
        ...(needsPhone ? {} : { refreshToken }),
        isNewUser: false,
        needsPhone,
        requiresPhoneVerification: needsPhone,
        verificationComplete: !needsPhone,
      },
    };
  }

  // 2. New User Registration via Google
  // Preserve any pending restaurantName/fullName if user had started Email signup before clicking Google
  const pending = await pendingRegistrationStore.findByEmail(rawEmail).catch(() => null);
  await pendingRegistrationStore.delete(rawEmail).catch(() => {});

  // Generate strong random password hash so user account is protected
  const randomSecret = crypto.randomBytes(32).toString("hex");
  const passwordHash = await hashPassword(randomSecret);

  const fallbackName =
    googleUser.fullName?.trim() ||
    pending?.fullName?.trim() ||
    rawEmail
      .split("@")[0]
      ?.replace(/[._-]+/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase()) ||
    "Restaurant Owner";

  const newUser = await userStore.create({
    email: rawEmail,
    passwordHash,
    fullName: fallbackName,
    ...(pending?.restaurantName ? { restaurantName: pending.restaurantName } : {}),
    role: "RESTAURANT_OWNER",
    isVerified: true,
    emailVerified: true,
    phoneVerified: false,
  });

  const payload: TokenPayload = {
    userId: newUser.id,
    email: newUser.email,
    role: newUser.role,
    fullName: newUser.fullName,
    phone: null,
    emailVerified: true,
    phoneVerified: false,
    tokenType: "onboarding",
  };

  const token = signAccessToken(payload);

  await userStore.recordLogin({
    userId: newUser.id,
    email: newUser.email,
    method: "SIGNUP_GOOGLE",
    clientIp,
    userAgent,
  });

  await notifyAdminNewUserRegistration({
    event: "NEW_SIGNUP",
    email: newUser.email,
    fullName: newUser.fullName,
    restaurantName: newUser.restaurantName,
    phone: newUser.phone,
    signupMethod: "Google One-Click",
  });

  return {
    success: true,
    status: 201,
    message: `Account created with Google! Please link your WhatsApp number & cafe name.`,
    data: {
      user: {
        id: newUser.id,
        email: newUser.email,
        role: newUser.role,
        fullName: newUser.fullName,
        restaurantName: newUser.restaurantName ?? null,
        phone: newUser.phone,
        emailVerified: true,
        phoneVerified: false,
      },
      token,
      isNewUser: true,
      needsPhone: true,
      requiresPhoneVerification: true,
      verificationComplete: false,
    },
  };
}
