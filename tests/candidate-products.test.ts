import { describe, expect, it } from "vitest";

import { presentCandidate } from "../src/lib/candidate-products";
import type { CandidateRecord } from "../src/types/candidate-catalog";

const candidate = (overrides: Partial<CandidateRecord> = {}) => ({
  product: {
    candidateId: "candidate-1", sourceProductId: "source-1", sourceUrl: "https://merchant.test/item",
    sourceMerchant: "Merchant", originalTitle: "Walnut Dice Tray", presentationTitle: "Walnut Dice Tray",
    sourceSku: "TRAY-WALNUT", category: "dice-accessories", description: "A folding tray for tabletop rolling.",
    material: "Walnut wood", dimensions: { Length: "12 in" }, packageContents: "One tray",
  },
  variants: [{ sourceVariantId: "v-1", sku: "TRAY-WALNUT", price: { amount: "24.99", currency: "USD", capturedAt: "2026-07-13T10:00:00.000Z" }, options: { Size: "Standard" }, stock: true }],
  optionValues: { Size: ["Standard"] }, purchasableCombinations: [{ Size: "Standard" }],
  images: [{ sourceUrl: "https://merchant.test/tray.jpg", localPath: "/images/candidates/tray.jpg", alt: "Walnut tray", audit: { status: "accepted", results: ["decoded"] } }],
  audit: { capturedAt: "2026-07-13T10:00:00.000Z", rightsStatus: "unverified-research-only", reviewStatus: "accepted", rejectionReasons: [] },
  provenance: { sourceMerchant: "Merchant", sourceProductUrl: "https://merchant.test/item", capturedAt: "2026-07-13T10:00:00.000Z" },
  ...overrides,
} as CandidateRecord);

describe("presentCandidate", () => {
  it("maps accepted records while preserving observed prices, SKUs, options, and specs", () => {
    const output = presentCandidate(candidate());
    expect(output.title).toBe("Walnut Dice Tray");
    expect(output.variants[0]).toMatchObject({ sku: "TRAY-WALNUT", price: { amount: "24.99", currency: "USD" }, options: { Size: "Standard" } });
    expect(output.specs).toEqual({ Material: "Walnut wood", Dimensions: "Length: 12 in", "Package contents": "One tray" });
    expect(output.images).toEqual(["/images/candidates/tray.jpg"]);
  });

  it("omits provenance and source fields from consumer output", () => {
    const output = presentCandidate(candidate());
    expect(JSON.stringify(output)).not.toMatch(/source|merchant|provenance|candidateId/i);
  });

  it("rejects records that are not audit-approved or lack accepted local images", () => {
    expect(() => presentCandidate(candidate({ audit: { capturedAt: "2026-07-13T10:00:00.000Z", rightsStatus: "unverified-research-only", reviewStatus: "flagged", rejectionReasons: ["x"] } }))).toThrow(/accepted/i);
    expect(() => presentCandidate(candidate({ images: [{ sourceUrl: "https://merchant.test/tray.jpg" }] }))).toThrow(/image/i);
  });

  it("rejects protected franchise and source terms instead of rewriting them", () => {
    expect(() => presentCandidate(candidate({ product: { ...candidate().product, presentationTitle: "Pokemon Dice Tray" } }))).toThrow(/protected/i);
    expect(() => presentCandidate(candidate({ product: { ...candidate().product, description: "Merchant exclusive item" } }))).toThrow(/source/i);
  });

  it("does not invent SKUs for unavailable variants or accept traversing image paths", () => {
    const base = candidate();
    const unavailable = { ...base.variants[0], sku: undefined, stock: false };
    expect(() => presentCandidate({ ...base, variants: [unavailable] } as CandidateRecord)).toThrow(/SKU/i);
    expect(() => presentCandidate({ ...base, images: [{ ...base.images[0], localPath: "/images/../private.jpg" }] } as CandidateRecord)).toThrow(/image/i);
  });
});
