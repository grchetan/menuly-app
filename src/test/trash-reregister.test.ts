import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "../server/db";
import { signAccessToken } from "../server/auth/security";
import { userStore } from "../server/auth/store";
import {
  checkEmailAvailability,
  signupUser,
  verifyUserOtp,
  loginUser,
} from "../server/auth/service";
import { handleGoogleAuth } from "../server/auth/google";
import {
  getOrCreateUserRestaurant,
  getAllRestaurantsForAdmin,
  getPublicRestaurantMenu,
} from "../server/restaurant/service";
import { getCommunityRestaurants } from "../server/community/service";
import { generateDynamicSitemapXml } from "../server/seo/sitemap";
import { handleApiRoute } from "../server/router";

describe("Admin Trash Behavior, Menu Hiding & Fresh Re-Registration", () => {
  const emailAdminFlow = `vitest-trash-admin-${Date.now()}@example.com`;
  const emailOtpTest = `vitest-trash-otp-${Date.now()}@example.com`;
  const googleTestEmail = `vitest-trash-google-${Date.now()}@example.com`;
  let adminToken = "";
  let adminUserId = "";
  let adminSlug = "";

  beforeAll(async () => {
    adminToken = signAccessToken({
      userId: "usr-superadmin-trash-test",
      email: "menulyofficial@gmail.com",
      role: "SUPER_ADMIN",
      fullName: "Master Admin",
    });

    // Seed PostgreSQL owner + restaurant and warm public menu cache
    const u1 = await prisma.user.create({
      data: {
        email: emailAdminFlow,
        passwordHash: "vitest_placeholder_hash",
        fullName: "Trashed Cafe Owner",
        restaurantName: "Delete Test Cafe",
        phone: "+919876500112",
        role: "RESTAURANT_OWNER",
        isVerified: true,
      },
    });
    adminUserId = u1.id;

    const rest = await getOrCreateUserRestaurant(
      adminUserId,
      emailAdminFlow,
      "Trashed Cafe Owner",
      "RESTAURANT_OWNER"
    );
    adminSlug = rest.restaurant!.slug;

    const liveMenu = await getPublicRestaurantMenu(adminSlug);
    expect(liveMenu).not.toBeNull();
  });

  afterAll(async () => {
    for (const email of [emailAdminFlow, emailOtpTest, googleTestEmail]) {
      const storeUser = await userStore.findByEmail(email);
      if (storeUser) {
        await userStore.purge(storeUser.id);
      }
      const users = await prisma.user.findMany({ where: { email }, select: { id: true } });
      for (const u of users) {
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

  it("hides trashed user, restaurant, public menu, community listing, and sitemap XML, then restores cleanly", async () => {
    // Move owner & restaurant into 30-day Trash via Admin API
    const deleteRes = await handleApiRoute(
      new Request("http://localhost/api/admin/users/delete", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ userId: adminUserId }),
      })
    );
    expect(deleteRes?.status).toBe(200);

    // 1. Account appears in Admin Trash tab
    const trashRes = await handleApiRoute(
      new Request("http://localhost/api/admin/trash", {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    );
    const trashBody = await trashRes!.json();
    expect((trashBody.trash as any[]).some((t) => t.id === adminUserId)).toBe(true);

    // 2. Hidden from Admin Users list
    const usersRes = await handleApiRoute(
      new Request("http://localhost/api/admin/users", {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    );
    const usersBody = await usersRes!.json();
    expect((usersBody.users as any[]).some((u) => u.id === adminUserId)).toBe(false);

    // 3. Hidden from Admin Restaurants list
    const adminRestaurants = await getAllRestaurantsForAdmin();
    expect(adminRestaurants.some((r) => r.slug === adminSlug)).toBe(false);

    // 4. Public Menu cache invalidated & hidden
    const publicMenuAfterDelete = await getPublicRestaurantMenu(adminSlug);
    expect(publicMenuAfterDelete).toBeNull();

    // 5. Hidden from Community & Sitemap XML
    const communityRes = await getCommunityRestaurants({ limit: 100 });
    expect(communityRes.restaurants.some((r) => r.slug === adminSlug)).toBe(false);
    const sitemapXml = await generateDynamicSitemapXml("https://menulyindia.online");
    expect(sitemapXml).not.toContain(adminSlug);

    // 6. Restore from Trash brings account & restaurant back
    const restoreRes = await handleApiRoute(
      new Request("http://localhost/api/admin/trash/restore", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ userId: adminUserId }),
      })
    );
    expect(restoreRes?.status).toBe(200);

    const restoredRestaurants = await getAllRestaurantsForAdmin();
    expect(restoredRestaurants.some((r) => r.slug === adminSlug)).toBe(true);
    const publicMenuAfterRestore = await getPublicRestaurantMenu(adminSlug);
    expect(publicMenuAfterRestore).not.toBeNull();
  });

  it("blocks login while soft-deleted, then allows soft-deleted user to re-register fresh via Email+OTP", async () => {
    // 1. Register initial user
    const initialSignup = await signupUser({
      email: emailOtpTest,
      password: "InitialPassword123!",
      fullName: "First Owner",
      restaurantName: "Old Cafe",
      phone: "9876500112",
      clientIp: "10.0.0.40",
    });
    expect(initialSignup.success).toBe(true);

    const initialVerified = await verifyUserOtp({
      email: emailOtpTest,
      otp: initialSignup.data!.devOtp!,
      type: "SIGNUP",
      clientIp: "10.0.0.40",
    });
    expect(initialVerified.success).toBe(true);
    const oldUserId = initialVerified.data!.user!.id;

    // 2. Soft delete into Trash
    expect(await userStore.softDelete(oldUserId)).toBe(true);

    // Login remains blocked while in Trash
    const loginBlocked = await loginUser({ email: emailOtpTest, password: "InitialPassword123!" });
    expect(loginBlocked.success).toBe(false);
    expect(loginBlocked.status).toBe(403);

    // 3. Email availability treats trashed email as available for fresh signup
    const avail = await checkEmailAvailability(emailOtpTest);
    expect(avail.success).toBe(true);
    expect(avail.data?.exists).toBe(false);

    // 4. Fresh signup + OTP verification purges old trashed user and registers new active user
    const freshSignup = await signupUser({
      email: emailOtpTest,
      password: "FreshPassword123!",
      fullName: "Refreshed Owner",
      restaurantName: "Brand New Cafe",
      phone: "9876500112",
      clientIp: "10.0.0.41",
    });
    expect(freshSignup.success).toBe(true);

    const freshVerified = await verifyUserOtp({
      email: emailOtpTest,
      otp: freshSignup.data!.devOtp!,
      type: "SIGNUP",
      clientIp: "10.0.0.41",
    });
    expect(freshVerified.success).toBe(true);
    expect(freshVerified.data?.user?.id).not.toBe(oldUserId);

    // New credentials work and deletedAt is cleared
    const freshLogin = await loginUser({ email: emailOtpTest, password: "FreshPassword123!" });
    expect(freshLogin.success).toBe(true);
    const reloadedUser = await userStore.findByEmail(emailOtpTest);
    expect(reloadedUser?.deletedAt ?? null).toBeNull();
  });

  it("allows soft-deleted Google user to re-register cleanly via Google Auth while keeping banned users blocked", async () => {
    const firstGoogle = await handleGoogleAuth({
      googleUser: {
        email: googleTestEmail,
        fullName: "Google Cafe First",
        emailVerified: true,
      },
      clientIp: "10.0.0.42",
    });
    expect(firstGoogle.success).toBe(true);
    const firstUserId = firstGoogle.data!.user!.id;

    // Soft-delete Google user into Trash
    expect(await userStore.softDelete(firstUserId)).toBe(true);

    // Re-register with same Google account -> starts clean as a fresh user
    const reRegisterGoogle = await handleGoogleAuth({
      googleUser: {
        email: googleTestEmail,
        fullName: "Google Cafe Reborn",
        emailVerified: true,
      },
      clientIp: "10.0.0.43",
    });
    expect(reRegisterGoogle.success).toBe(true);
    expect(reRegisterGoogle.data?.isNewUser).toBe(true);
    expect(reRegisterGoogle.data?.user?.id).not.toBe(firstUserId);

    // Banned users remain strictly blocked
    await userStore.setBan(reRegisterGoogle.data!.user!.id, true, "Policy violation");
    const bannedAttempt = await handleGoogleAuth({
      googleUser: {
        email: googleTestEmail,
        fullName: "Google Cafe Reborn",
        emailVerified: true,
      },
      clientIp: "10.0.0.44",
    });
    expect(bannedAttempt.success).toBe(false);
    expect(bannedAttempt.status).toBe(403);
  });
});
