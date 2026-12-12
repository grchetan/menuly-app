import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "../server/db";
import { signAccessToken } from "../server/auth/security";
import { updateUserProfile } from "../server/auth/service";
import {
  getOrCreateUserRestaurant,
  updateRestaurant,
  getAllRestaurantsForAdmin,
} from "../server/restaurant/service";
import { handleApiRoute } from "../server/router";

describe("Admin Dashboard Live Restaurant & Owner Name Sync", () => {
  let ownerId = "";
  let restaurantId = "";
  let adminToken = "";
  const ownerEmail = `vitest-admin-sync-${Date.now()}@example.com`;

  beforeAll(async () => {
    const user = await prisma.user.create({
      data: {
        email: ownerEmail,
        passwordHash: "vitest_hash_placeholder",
        fullName: "Rohan Sharma",
        restaurantName: "Old Corner Tea",
        role: "RESTAURANT_OWNER",
        isVerified: true,
      },
      select: { id: true, email: true, fullName: true },
    });
    ownerId = user.id;

    const rest = await getOrCreateUserRestaurant(ownerId, ownerEmail, user.fullName, "RESTAURANT_OWNER");
    restaurantId = rest.restaurant!.id;

    adminToken = signAccessToken({
      userId: "usr-superadmin-test",
      email: "menulyofficial@gmail.com",
      role: "SUPER_ADMIN",
      fullName: "Master Admin",
    });
  });

  afterAll(async () => {
    if (restaurantId) {
      await prisma.menuItem.deleteMany({ where: { restaurantId } }).catch(() => {});
      await prisma.category.deleteMany({ where: { restaurantId } }).catch(() => {});
      await prisma.restaurant.deleteMany({ where: { id: restaurantId } }).catch(() => {});
    }
    if (ownerId) {
      await prisma.user.deleteMany({ where: { id: ownerId } }).catch(() => {});
    }
  });

  it("syncs Restaurant Name and Owner Name from Profile update to both Admin tables", async () => {
    const profileRes = await updateUserProfile({
      userId: ownerId,
      fullName: "Rohan Verma",
      restaurantName: "Saffron Rooftop Bistro",
    });
    expect(profileRes.success).toBe(true);

    // 1. Check /api/admin/restaurants service
    const adminRestaurants = await getAllRestaurantsForAdmin();
    const matchRest = adminRestaurants.find((r) => r.id === restaurantId);
    expect(matchRest?.name).toBe("Saffron Rooftop Bistro");
    expect(matchRest?.ownerName).toBe("Rohan Verma");

    // 2. Check /api/admin/users HTTP response
    const req = new Request("http://localhost/api/admin/users", {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const res = await handleApiRoute(req);
    expect(res).not.toBeNull();
    expect(res!.status).toBe(200);
    const data = await res!.json();
    const matchUser = (data.users as any[]).find((u) => u.id === ownerId);
    expect(matchUser).toBeDefined();
    expect(matchUser.fullName).toBe("Rohan Verma");
    expect(matchUser.restaurantName).toBe("Saffron Rooftop Bistro");
    expect(matchUser.restaurant?.name).toBe("Saffron Rooftop Bistro");
  });

  it("syncs Restaurant Name when owner updates restaurant directly via updateRestaurant", async () => {
    await updateRestaurant(ownerId, { name: "Heritage Chai & Grill" });

    const updatedUser = await prisma.user.findUnique({
      where: { id: ownerId },
      select: { restaurantName: true },
    });
    expect(updatedUser?.restaurantName).toBe("Heritage Chai & Grill");

    const adminRestaurants = await getAllRestaurantsForAdmin();
    const matchRest = adminRestaurants.find((r) => r.id === restaurantId);
    expect(matchRest?.name).toBe("Heritage Chai & Grill");
  });
});
