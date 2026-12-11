// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { render, screen } from "@testing-library/react";
import { prisma } from "../server/db";
import { getOrCreateUserRestaurant, addDish, updateDish } from "../server/restaurant/service";
import { getSmartDishImageUrl } from "../lib/dish-images";
import { INITIAL_DEMO_MENU, type FullMenu } from "../lib/restaurant";
import { MenuView } from "../components/MenuView";

describe("New Owner Empty Menu Start & Auto Real Dish Image Suite", () => {
  let ownerUserId = "";
  let restaurantId = "";

  beforeAll(async () => {
    const email = `vitest-empty-menu-${Date.now()}@example.com`;
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: "vitest_hash_placeholder",
        fullName: "Vitest Empty Menu Owner",
        restaurantName: "Vitest Saffron Cafe",
        role: "RESTAURANT_OWNER",
      },
      select: { id: true },
    });
    ownerUserId = user.id;
  });

  afterAll(async () => {
    if (restaurantId) {
      await prisma.menuItem.deleteMany({ where: { restaurantId } }).catch(() => {});
      await prisma.category.deleteMany({ where: { restaurantId } }).catch(() => {});
      await prisma.restaurant.deleteMany({ where: { id: restaurantId } }).catch(() => {});
    }
    if (ownerUserId) {
      await prisma.user.deleteMany({ where: { id: ownerUserId } }).catch(() => {});
    }
  });

  it("initializes brand-new restaurant owners with an empty menu (0 categories, 0 dishes)", async () => {
    const res = await getOrCreateUserRestaurant(
      ownerUserId,
      "vitest-owner@example.com",
      "Vitest Empty Menu Owner",
      "RESTAURANT_OWNER"
    );
    expect(res.restaurant).toBeTruthy();
    restaurantId = res.restaurant!.id;
    expect(res.restaurant!.name).toBe("Vitest Saffron Cafe");
    expect(res.categories).toEqual([]);
    expect(res.items).toEqual([]);
  });

  it("auto-assigns matching real HTTPS food photos when owner adds dishes without uploading an image", async () => {
    const dosa = await addDish(ownerUserId, {
      categoryId: "__NEW__",
      name: "Masala Dosa",
      price: 140,
      isVeg: true,
    });

    expect(dosa.name).toBe("Masala Dosa");
    expect(dosa.is_veg).toBe(true);
    expect(dosa.image_url).toBe(getSmartDishImageUrl("Masala Dosa", "Main Menu", true));
    expect(dosa.image_url).toMatch(/^https:\/\//);

    const chicken = await addDish(ownerUserId, {
      categoryId: dosa.category_id,
      name: "Tandoori Chicken",
      price: 290,
      isVeg: false,
    });

    expect(chicken.is_veg).toBe(false);
    expect(chicken.image_url).toBe(getSmartDishImageUrl("Tandoori Chicken", "Main Menu", false));
    expect(chicken.image_url).not.toBe(dosa.image_url);

    // Clearing imageUrl on update should gracefully fall back to auto real dish photo
    const updated = await updateDish(ownerUserId, dosa.id, { imageUrl: "" });
    expect(updated.image_url).toBe(getSmartDishImageUrl("Masala Dosa", null, true));
  });

  it("renders helpful Menu Coming Soon empty state on public MenuView when menu has zero dishes", () => {
    const emptyMenu: FullMenu = {
      ...INITIAL_DEMO_MENU,
      restaurant: {
        ...INITIAL_DEMO_MENU.restaurant,
        name: "Brand New Cafe",
      },
      categories: [],
      items: [],
    };

    render(<MenuView menu={emptyMenu} compact />);
    expect(screen.getByText("Menu Coming Soon")).toBeInTheDocument();
    expect(screen.getByText(/Brand New Cafe is currently adding dishes/i)).toBeInTheDocument();
  });
});
