import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  discoverProducts,
  normalizeQuery,
  parseShopState,
  predictProducts,
  serializeShopState,
} from "@/lib/product-discovery";
import type { CategorySlug, ConsumerProduct } from "@/types/catalog";

function product(
  id: string,
  title: string,
  category: CategorySlug,
  price: number,
  fields: Partial<Pick<ConsumerProduct, "description" | "materials" | "colors">> = {},
): ConsumerProduct {
  return {
    id,
    slug: id,
    sku: `SKU-${id}`,
    title,
    description: fields.description ?? "Tabletop accessory",
    category,
    price,
    images: [`/${id}.webp`],
    materials: fields.materials ?? ["Composite"],
    colors: fields.colors ?? ["Natural"],
    specs: {},
    options: [], variants: [],
  };
}

const fixtures: ConsumerProduct[] = [
  product("tower", "Castle Tower", "dice-accessories", 3999, { description: "A blue rolling tray" }),
  product("token-low", "Dry Erase Tokens", "game-night", 1299, { materials: ["Blue acrylic"] }),
  product("token-high", "Premium Counters", "game-night", 2499, { colors: ["Blue"], description: "Reusable tokens" }),
  product("tray-one", "Travel Tray One", "rpg-accessories", 1899),
  product("tray-two", "Travel Tray Two", "rpg-accessories", 1999),
  product("tray-three", "Travel Tray Three", "rpg-accessories", 2099),
  product("tray-four", "Travel Tray Four", "rpg-accessories", 2199),
  product("tray-five", "Travel Tray Five", "rpg-accessories", 2299),
  product("tray-six", "Travel Tray Six", "rpg-accessories", 2399),
];

describe("product discovery", () => {
  it("normalizes query casing and whitespace", () => {
    expect(normalizeQuery("  BLUE\t  TrAy  ")).toBe("blue tray");
  });

  it("normalizes composed and decomposed accents for accent-insensitive search", () => {
    expect(normalizeQuery("CAFÉ")).toBe("cafe");
    expect(normalizeQuery("Cafe\u0301")).toBe("cafe");
  });

  it("does not import the raw-backed products module", () => {
    const source = readFileSync(resolve(process.cwd(), "src/lib/product-discovery.ts"), "utf8");
    expect(source).not.toContain('from "@/lib/products"');
    expect(source).not.toContain("from '@/lib/products'");
  });

  it("falls back for unsupported URL values", () => {
    expect(parseShopState(new URLSearchParams("category=unknown&query=%20Blue%20%20Tray%20&sort=random"))).toEqual({
      category: "all",
      query: "blue tray",
      sort: "featured",
    });
  });

  it("serializes only non-default state in stable order", () => {
    expect(serializeShopState({ category: "game-night", query: "  BLUE   tray ", sort: "low" }))
      .toBe("category=game-night&query=blue+tray&sort=low");
    expect(serializeShopState({ category: "all", query: "", sort: "featured" })).toBe("");
  });

  it("matches every query term across title, category label, materials, colors, and sanitized description", () => {
    expect(discoverProducts(fixtures, { category: "all", query: "BLUE tray", sort: "featured" })
      .map(({ id }) => id)).toEqual(["tower"]);
    expect(discoverProducts(fixtures, { category: "all", query: "game night acrylic", sort: "featured" })
      .map(({ id }) => id)).toEqual(["token-low"]);
  });

  it("filters by category before sorting low to high", () => {
    expect(discoverProducts(fixtures, { category: "game-night", query: "", sort: "low" })
      .map(({ price }) => price)).toEqual([1299, 2499]);
  });

  it("sorts high to low without mutating the input and preserves featured order", () => {
    const originalOrder = fixtures.map(({ id }) => id);
    expect(discoverProducts(fixtures, { category: "game-night", query: "", sort: "high" })
      .map(({ price }) => price)).toEqual([2499, 1299]);
    expect(fixtures.map(({ id }) => id)).toEqual(originalOrder);
    expect(discoverProducts(fixtures, { category: "all", query: "tray", sort: "featured" })
      .map(({ id }) => id)).toEqual(["tower", "tray-one", "tray-two", "tray-three", "tray-four", "tray-five", "tray-six"]);
  });

  it("returns no predictions for a blank query", () => {
    expect(predictProducts(fixtures, "   ", 5)).toEqual([]);
  });

  it("limits predictions to five in discovered catalog order", () => {
    expect(predictProducts(fixtures, "tray", 5).map(({ id }) => id)).toEqual([
      "tower", "tray-one", "tray-two", "tray-three", "tray-four",
    ]);
  });

  it.each([
    [0, 0],
    [-2, 0],
    [2.9, 2],
    [Number.NaN, 0],
    [Number.POSITIVE_INFINITY, 5],
    [99, 5],
  ])("handles prediction limit %s deterministically", (limit, expectedLength) => {
    expect(predictProducts(fixtures, "tray", limit)).toHaveLength(expectedLength);
  });
});
