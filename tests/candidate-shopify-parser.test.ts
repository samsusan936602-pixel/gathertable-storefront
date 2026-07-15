import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { parseShopifyCandidate } from "../scripts/candidate-catalog/shopify-parser";
import { candidateRecordSchema } from "../scripts/candidate-catalog/schema";

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(resolve("tests", "fixtures", "candidate-catalog", name), "utf8"));

const source = {
  url: "https://tabletop-workshop.example/products/walnut-dice-tray.js",
  merchant: "Tabletop Workshop",
  currency: "USD",
  capturedAt: "2026-07-13T10:30:00+08:00",
  category: "dice-accessories" as const,
};

type MutableShopifyFixture = {
  variants: Array<{ sku: string; price: string; option2?: string }>;
  images: unknown[];
};

describe("parseShopifyCandidate", () => {
  it("preserves exact public Shopify facts in a schema-valid research record", () => {
    const record = parseShopifyCandidate(fixture("shopify-product.json"), source);

    expect(candidateRecordSchema.parse(record)).toEqual(record);
    expect(record.product).toMatchObject({
      sourceProductId: "987654321",
      sourceUrl: source.url,
      sourceMerchant: source.merchant,
      originalTitle: "Walnut Dice Tray",
      presentationTitle: "Walnut Dice Tray",
      description: "A folding dice tray with a soft lining.",
      availabilityText: "Ready to ship",
    });
    expect(record.product).not.toHaveProperty("material");
    expect(record.product.dimensions).toEqual({ value: "Small, Large" });
    expect(record.product).not.toHaveProperty("weight");
    expect(record.product).not.toHaveProperty("compatibility");
    expect(record.product).not.toHaveProperty("delivery");
    expect(record.product).not.toHaveProperty("packageContents");
    expect(record.product).not.toHaveProperty("care");
    expect(record.optionValues).toEqual({ Color: ["Forest", "Oxblood"], Size: ["Small", "Large"] });
    expect(record.variants).toEqual([
      { sourceVariantId: "11", sku: "WDT-F-S", price: { amount: "24.00", currency: "USD", capturedAt: source.capturedAt }, options: { Color: "Forest", Size: "Small" }, stock: true },
      { sourceVariantId: "12", sku: "WDT-F-L", price: { amount: "29.50", currency: "USD", capturedAt: source.capturedAt }, options: { Color: "Forest", Size: "Large" }, stock: false },
      { sourceVariantId: "13", sku: "WDT-O-S", price: { amount: "24.00", currency: "USD", capturedAt: source.capturedAt }, options: { Color: "Oxblood", Size: "Small" }, stock: true },
    ]);
    expect(record.images).toEqual([
      { sourceUrl: "https://cdn.shopify.com/s/files/tray-front.jpg", sourceImageId: "201", alt: "Walnut dice tray front", dimensions: { width: 1600, height: 1200 }, sourceVariantIds: ["11", "12"] },
      { sourceUrl: "https://cdn.shopify.com/s/files/tray-folded.jpg" },
    ]);
    expect(record.audit).toEqual({ capturedAt: source.capturedAt, rightsStatus: "unverified-research-only", reviewStatus: "pending", rejectionReasons: [] });
    expect(record.provenance).toEqual({ sourceMerchant: source.merchant, sourceProductUrl: source.url, capturedAt: source.capturedAt });
  });

  it("rejects missing stable identity, SKU, images, and malformed prices", () => {
    expect(() => parseShopifyCandidate(fixture("shopify-product-missing-fields.json"), source)).toThrow();
  });

  it("leaves unobserved product-level availability absent", () => {
    const payload = fixture("shopify-product.json") as Record<string, unknown>;
    delete payload.availability;
    expect(parseShopifyCandidate(payload, source).product).not.toHaveProperty("availabilityText");
  });

  it("extracts Shopify specifications from labeled list items, tables, and definition lists", () => {
    const payload = fixture("shopify-product-default-title.json") as Record<string, unknown>;
    payload.body_html = `<p>A premium accessory for every table.</p>
      <ul><li>Material: Solid walnut</li><li>Dimensions: 12 x 12 inches</li></ul>
      <table><tr><th>Weight</th><td>2 lb</td></tr><tr><th>Package contents</th><td>One tray and storage bag</td></tr></table>
      <dl><dt>Compatibility</dt><dd>Standard tabletop dice</dd><dt>Capacity</dt><dd>7 dice</dd></dl>`;
    const product = parseShopifyCandidate(payload, source).product;
    expect(product).toMatchObject({
      material: "Solid walnut",
      dimensions: { value: "12 x 12 inches" },
      weight: "2 lb",
      packageContents: "One tray and storage bag",
      compatibility: ["Standard tabletop dice", "Capacity: 7 dice"],
    });
    expect(product).not.toHaveProperty("care");
  });

  it("does not treat free-form paragraphs or Color-only options as specifications", () => {
    const payload = fixture("shopify-product-default-title.json") as Record<string, unknown>;
    payload.body_html = `<p>Material: Solid walnut</p><p>Weight: 2 lb</p><p>Why buy it: Built to last</p>`;
    payload.options = [{ name: "Color", values: ["Forest"] }];
    (payload.variants as Array<Record<string, unknown>>)[0].option1 = "Forest";
    const product = parseShopifyCandidate(payload, source).product;
    expect(product).not.toHaveProperty("material");
    expect(product).not.toHaveProperty("weight");
    expect(product).not.toHaveProperty("compatibility");
  });
  it("does not use policy wording embedded in a structured value", () => {
    const payload = fixture("shopify-product-default-title.json") as Record<string, unknown>;
    payload.body_html = `<dl><dt>Material</dt><dd>Beech wood; shipping policy details apply</dd><dt>Size</dt><dd>Large</dd></dl>`;
    const product = parseShopifyCandidate(payload, source).product;
    expect(product).not.toHaveProperty("material");
    expect(product.dimensions).toEqual({ value: "Large" });
  });
  it("does not use generic return wording embedded in structured evidence", () => {
    const payload = fixture("shopify-product-default-title.json") as Record<string, unknown>;
    payload.body_html = `<dl><dt>Material</dt><dd>Beech wood; return details apply</dd></dl>`;
    expect(parseShopifyCandidate(payload, source).product).not.toHaveProperty("material");
  });

  it("uses explicit Material and Size product options as specifications", () => {
    const payload = fixture("shopify-product-default-title.json") as Record<string, unknown>;
    payload.options = [
      { name: "Material", values: ["Walnut", "Maple"] },
      { name: "Size", values: ["Small", "Large"] },
    ];
    const variant = (payload.variants as Array<Record<string, unknown>>)[0];
    variant.option1 = "Walnut";
    variant.option2 = "Small";
    expect(parseShopifyCandidate(payload, source).product).toMatchObject({
      material: "Walnut, Maple",
      dimensions: { value: "Small, Large" },
    });
  });

  it("preserves precise explicit dimensions and material before option fallbacks", () => {
    const payload = fixture("shopify-product-default-title.json") as Record<string, unknown>;
    payload.body_html = `<table><tr><th>Dimensions</th><td>12 x 8 x 2 in</td></tr><tr><th>Material</th><td>Solid walnut with felt lining</td></tr></table>`;
    payload.options = [
      { name: "Material", values: ["Walnut", "Maple"] },
      { name: "Size", values: ["Small", "Large"] },
    ];
    const variant = (payload.variants as Array<Record<string, unknown>>)[0];
    variant.option1 = "Walnut";
    variant.option2 = "Small";
    expect(parseShopifyCandidate(payload, source).product).toMatchObject({
      material: "Solid walnut with felt lining",
      dimensions: { value: "12 x 8 x 2 in" },
    });
  });

  it("separates adjacent minified block elements in the description", () => {
    const payload = fixture("shopify-product-default-title.json") as Record<string, unknown>;
    payload.body_html = `<p>First paragraph.</p><p>Second paragraph.</p><ul><li>Third block.</li></ul>`;
    expect(parseShopifyCandidate(payload, source).product.description).toBe("First paragraph. Second paragraph. Third block.");
  });

  it("omits the whole description when it contains internal or policy wording", () => {
    const payload = fixture("shopify-product.json") as Record<string, unknown>;
    payload.body_html = `<p>A folding dice tray.</p><p>Vendor shipping and refund notes.</p>`;
    expect(parseShopifyCandidate(payload, source).product).not.toHaveProperty("description");
  });

  it("omits descriptions containing hyphenated delivery-policy wording", () => {
    const payload = fixture("shopify-product.json") as Record<string, unknown>;
    payload.body_html = `<p>A folding dice tray. Delivery-policy details apply.</p>`;
    expect(parseShopifyCandidate(payload, source).product).not.toHaveProperty("description");
  });

  it("retains a neutral product description", () => {
    expect(parseShopifyCandidate(fixture("shopify-product.json"), source).product.description).toBe("A folding dice tray with a soft lining.");
  });

  it("does not use standalone generic policy wording as description or specification evidence", () => {
    const payload = fixture("shopify-product-default-title.json") as Record<string, unknown>;
    payload.body_html = `<p>Privacy policy</p><dl><dt>Material</dt><dd>Privacy policy</dd><dt>Compatibility</dt><dd>Terms of service</dd></dl>`;
    const product = parseShopifyCandidate(payload, source).product;
    expect(product).not.toHaveProperty("description");
    expect(product).not.toHaveProperty("material");
    expect(product).not.toHaveProperty("compatibility");
  });

  it("treats a single default variant as a true no-option product", () => {
    const payload = {
      id: 444,
      title: "Plain Dice Cup",
      options: [],
      variants: [{ id: 445, sku: "CUP-PLAIN", price: "12.00", available: true, option1: "Default Title" }],
      images: ["https://cdn.shopify.com/cup.jpg"],
    };
    const record = parseShopifyCandidate(payload, source);
    expect(record.optionValues).toEqual({});
    expect(record.variants[0].options).toEqual({});
    expect(record.purchasableCombinations).toEqual([{}]);
  });

  it("normalizes Shopify's Title / Default Title sentinel to no options", () => {
    const record = parseShopifyCandidate(fixture("shopify-product-default-title.json"), source);
    expect(record.optionValues).toEqual({});
    expect(record.variants[0].options).toEqual({});
    expect(record.purchasableCombinations).toEqual([{}]);
  });

  it("includes only explicitly available variants in purchasable combinations", () => {
    const record = parseShopifyCandidate(fixture("shopify-product.json"), source);
    expect(record.purchasableCombinations).toEqual([
      { Color: "Forest", Size: "Small" },
      { Color: "Oxblood", Size: "Small" },
    ]);
    expect(record.variants).toHaveLength(3);
  });

  it("rejects duplicate source variant IDs", () => {
    const payload = fixture("shopify-product.json") as { variants: Array<{ id: number }> };
    payload.variants[1].id = payload.variants[0].id;
    expect(() => parseShopifyCandidate(payload, source)).toThrow(/variant IDs must be unique/i);
  });

  it.each([
    ["duplicate option names", [{ name: "Color", values: ["Red"] }, { name: "Color", values: ["Blue"] }]],
    ["duplicate option values", [{ name: "Color", values: ["Red", "Red"] }]],
  ])("rejects %s", (_name, options) => {
    const payload = fixture("shopify-product.json") as Record<string, unknown>;
    payload.options = options;
    expect(() => parseShopifyCandidate(payload, source)).toThrow();
  });

  it("allows a missing SKU only when the source marks the variant unavailable", () => {
    const payload = fixture("shopify-product.json") as { variants: Array<{ sku?: string; available: boolean }> };
    delete payload.variants[1].sku;
    const record = parseShopifyCandidate(payload, source);
    expect(record.variants[1].sku).toBeUndefined();
    delete payload.variants[0].sku;
    expect(() => parseShopifyCandidate(payload, source)).toThrow();
  });

  it.each([
    ["a purchasable variant without a SKU", (payload: MutableShopifyFixture) => { payload.variants[0].sku = " "; }],
    ["no images", (payload: MutableShopifyFixture) => { payload.images = []; }],
    ["a malformed price", (payload: MutableShopifyFixture) => { payload.variants[0].price = "24.999"; }],
    ["an inconsistent option combination", (payload: MutableShopifyFixture) => { payload.variants[0].option2 = "Medium"; }],
  ])("rejects %s", (_name, mutate) => {
    const payload = fixture("shopify-product.json") as MutableShopifyFixture;
    mutate(payload);
    expect(() => parseShopifyCandidate(payload, source)).toThrow();
  });
});
