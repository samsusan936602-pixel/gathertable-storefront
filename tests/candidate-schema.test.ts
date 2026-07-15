import { describe, expect, it } from "vitest";

import { candidateRecordSchema } from "../scripts/candidate-catalog/schema";

const validRecord = () => ({
  product: {
    candidateId: "role4-wooden-dice-tray",
    sourceProductId: "gid://shopify/Product/123",
    sourceUrl: "HTTPS://supplier.example/products/dice-tray",
    sourceMerchant: "Example Tabletop",
    originalTitle: "Wooden Dice Tray - Oak",
    presentationTitle: "Wooden Dice Tray",
    sourceSku: "TRAY-OAK",
    category: "rpg-accessories",
    description: "A wooden rolling tray.",
    packageContents: "One dice tray",
    care: "Wipe clean with a dry cloth.",
    availabilityText: "In stock",
  },
  variants: [
    {
      sku: "TRAY-OAK-S",
      price: {
        amount: "24.99",
        currency: "USD",
        capturedAt: "2026-07-13T10:15:30.000Z",
      },
      options: { Material: "Oak", Size: "Small" },
      stock: true,
    },
  ],
  optionValues: { Material: ["Oak"], Size: ["Small"] },
  purchasableCombinations: [{ Material: "Oak", Size: "Small" }],
  images: [
    {
      sourceUrl: "https://supplier.example/images/tray.jpg",
      localPath: ".candidate-catalog/images/tray.jpg",
      alt: "Wooden dice tray",
      dimensions: { width: 1600, height: 1200 },
      audit: { status: "accepted", results: ["decoded", "minimum-size"] },
    },
  ],
  audit: {
    capturedAt: "2026-07-13T10:15:30.000Z",
    rightsStatus: "unverified-research-only",
    reviewStatus: "accepted",
    rejectionReasons: [],
  },
  provenance: {
    sourceMerchant: "Example Tabletop",
    sourceProductUrl: "HTTPS://supplier.example/products/dice-tray",
    capturedAt: "2026-07-13T10:15:30.000Z",
  },
});

describe("candidateRecordSchema", () => {
  it("accepts a complete research candidate without adding unknown facts", () => {
    const parsed = candidateRecordSchema.parse(validRecord());

    expect(parsed).toEqual(validRecord());
    expect(parsed.variants[0].stock).toBe(true);
    expect(parsed.product).not.toHaveProperty("material");
  });

  it("rejects a missing source URL", () => {
    const record = validRecord();
    const product: Partial<typeof record.product> = { ...record.product };
    Reflect.deleteProperty(product, "sourceUrl");

    expect(candidateRecordSchema.safeParse({ ...record, product }).success).toBe(false);
  });

  it("rejects a missing SKU", () => {
    const record = validRecord();
    const variant: Partial<(typeof record.variants)[number]> = { ...record.variants[0] };
    Reflect.deleteProperty(variant, "sku");

    expect(candidateRecordSchema.safeParse({ ...record, variants: [variant] }).success).toBe(false);
  });

  it("rejects malformed currency", () => {
    const record = validRecord();
    record.variants[0].price.currency = "$";

    expect(candidateRecordSchema.safeParse(record).success).toBe(false);
  });

  it("rejects variant options outside the declared option combinations", () => {
    const record = validRecord();
    record.variants[0].options.Size = "Large";

    expect(candidateRecordSchema.safeParse(record).success).toBe(false);
  });

  it("rejects a valid-value tuple that is not an exact purchasable combination", () => {
    const record = validRecord();
    record.optionValues.Material.push("Walnut");
    record.optionValues.Size.push("Large");
    record.variants[0].options = { Material: "Oak", Size: "Large" };
    record.purchasableCombinations = [
      { Material: "Oak", Size: "Small" },
      { Material: "Walnut", Size: "Large" },
    ];

    expect(candidateRecordSchema.safeParse(record).success).toBe(false);
  });

  it("allows unknown-stock variants to be omitted from purchasable combinations", () => {
    const record = validRecord();
    Reflect.deleteProperty(record.variants[0], "stock");
    record.purchasableCombinations = [];

    expect(candidateRecordSchema.safeParse(record).success).toBe(true);
  });

  it("rejects a purchasable combination backed only by an unknown-stock variant", () => {
    const record = validRecord();
    Reflect.deleteProperty(record.variants[0], "stock");

    expect(candidateRecordSchema.safeParse(record).success).toBe(false);
  });

  it("requires every explicitly in-stock variant combination", () => {
    const record = validRecord();
    record.variants[0] = { ...record.variants[0], stock: true };
    record.purchasableCombinations = [];

    expect(candidateRecordSchema.safeParse(record).success).toBe(false);
  });

  it("accepts only the explicitly in-stock combination in a mixed-stock record", () => {
    const record = validRecord();
    record.optionValues.Material.push("Walnut");
    const unknownVariant = { ...record.variants[0], sku: "TRAY-WALNUT-S", options: { Material: "Walnut", Size: "Small" } };
    Reflect.deleteProperty(unknownVariant, "stock");
    record.variants = [
      { ...record.variants[0], stock: true },
      unknownVariant,
    ];

    expect(candidateRecordSchema.safeParse(record).success).toBe(true);
  });

  it("rejects an explicitly unavailable variant value outside optionValues", () => {
    const record = validRecord();
    record.variants[0].stock = false;
    record.variants[0].options.Size = "XL";
    record.purchasableCombinations = [];

    expect(candidateRecordSchema.safeParse(record).success).toBe(false);
  });

  it("rejects an unknown-stock variant value outside optionValues", () => {
    const record = validRecord();
    Reflect.deleteProperty(record.variants[0], "stock");
    record.variants[0].options.Size = "XL";
    record.purchasableCombinations = [];

    expect(candidateRecordSchema.safeParse(record).success).toBe(false);
  });

  it("accepts an unavailable variant whose options are fully declared", () => {
    const record = validRecord();
    record.optionValues.Size.push("Large");
    record.variants[0] = {
      ...record.variants[0],
      options: { Material: "Oak", Size: "Large" },
      stock: false,
    };
    record.purchasableCombinations = [];

    expect(candidateRecordSchema.safeParse(record).success).toBe(true);
  });

  it("rejects a variant with a missing option name", () => {
    const record = validRecord();
    const options: Partial<typeof record.variants[0]["options"]> = {
      ...record.variants[0].options,
    };
    Reflect.deleteProperty(options, "Size");
    record.variants[0].options = options as typeof record.variants[0]["options"];

    expect(candidateRecordSchema.safeParse(record).success).toBe(false);
  });

  it("rejects a variant with an extra option name", () => {
    const record = validRecord();
    (record.variants[0].options as Record<string, string>).Color = "Natural";

    expect(candidateRecordSchema.safeParse(record).success).toBe(false);
  });

  it("requires design identity, presentation, availability, review, and provenance fields", () => {
    const record = validRecord();
    const product: Partial<typeof record.product> = { ...record.product };
    Reflect.deleteProperty(product, "candidateId");

    expect(candidateRecordSchema.safeParse({ ...record, product }).success).toBe(false);
    expect(candidateRecordSchema.safeParse({ ...record, provenance: undefined }).success).toBe(false);
    expect(
      candidateRecordSchema.safeParse({
        ...record,
        audit: { ...record.audit, reviewStatus: undefined },
      }).success,
    ).toBe(false);
  });

  it("rejects a missing capture time", () => {
    const record = validRecord();
    const audit: Partial<typeof record.audit> = { ...record.audit };
    Reflect.deleteProperty(audit, "capturedAt");

    expect(candidateRecordSchema.safeParse({ ...record, audit }).success).toBe(false);
  });

  it("rejects every rights status except unverified-research-only", () => {
    const record = validRecord();

    expect(
      candidateRecordSchema.safeParse({
        ...record,
        audit: { ...record.audit, rightsStatus: "licensed" },
      }).success,
    ).toBe(false);
  });
});
