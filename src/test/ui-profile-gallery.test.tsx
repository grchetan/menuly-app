// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { render, screen } from "@testing-library/react";
import { Input } from "../components/ui/input";
import { Textarea } from "../components/ui/textarea";
import { prisma } from "../server/db";
import { updateUserProfile } from "../server/auth/service";
import { getOrCreateUserRestaurant } from "../server/restaurant/service";
import { getCommunityRestaurantBySlug } from "../server/community/service";

describe("Square Inputs, Restaurant Logo & Gallery Storefront Suite", () => {
  let ownerId = "";
  let restaurantId = "";
  let slug = "";

  beforeAll(async () => {
    const email = `vitest-gallery-${Date.now()}@example.com`;
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: "vitest_hash_placeholder",
        fullName: "Gallery Owner",
        restaurantName: "Gallery Bistro",
        role: "RESTAURANT_OWNER",
        isVerified: true,
      },
      select: { id: true, email: true, fullName: true },
    });
    ownerId = user.id;

    const rest = await getOrCreateUserRestaurant(ownerId, user.email, user.fullName, "RESTAURANT_OWNER");
    restaurantId = rest.restaurant!.id;
    slug = rest.restaurant!.slug;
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

  it("renders Input and Textarea components with square corners (rounded-none)", () => {
    render(
      <div>
        <Input placeholder="Square Name Input" />
        <Textarea placeholder="Square Description Area" />
      </div>
    );

    const inputEl = screen.getByPlaceholderText("Square Name Input");
    const textareaEl = screen.getByPlaceholderText("Square Description Area");

    expect(inputEl.className).toContain("rounded-none");
    expect(inputEl.className).not.toContain("rounded-md");
    expect(textareaEl.className).toContain("rounded-none");
    expect(textareaEl.className).not.toContain("rounded-md");
  });

  it("saves sanitized galleryPhotos & restaurant logoUrl in updateUserProfile and serves them to storefront", async () => {
    const res = await updateUserProfile({
      userId: ownerId,
      logoUrl: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=400",
      galleryPhotos: [
        "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=800",
        "javascript:alert(1)",
        "https://images.unsplash.com/photo-1552566626-52f8b828add9?w=800",
      ],
    });
    expect(res.success).toBe(true);

    const refreshed = await getOrCreateUserRestaurant(ownerId, "vitest-gallery@example.com", "Gallery Owner", "RESTAURANT_OWNER");
    expect(refreshed.restaurant?.logo_url).toBe("https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=400");
    expect(refreshed.restaurant?.galleryPhotos).toEqual([
      "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=800",
      "https://images.unsplash.com/photo-1552566626-52f8b828add9?w=800",
    ]);

    const storefront = await getCommunityRestaurantBySlug(slug);
    expect(storefront?.logoUrl).toBe("https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=400");
    expect(storefront?.galleryPhotos).toHaveLength(2);
  });
});
