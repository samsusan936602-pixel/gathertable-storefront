import { describe, expect, it } from "vitest";

import { auditCandidateImages } from "../scripts/candidate-catalog/image-pipeline";
import type { CandidateRecord } from "../src/types/candidate-catalog";

const record = (): CandidateRecord => ({
  product: {
    candidateId: "p1", sourceProductId: "p1",
    sourceUrl: "https://shop.test/products/p1", sourceMerchant: "Shop",
    originalTitle: "Wood Tray", presentationTitle: "Wood Tray",
    sourceSku: "P1", category: "dice-accessories", material: "Wood",
  },
  variants: [{ sku: "P1", price: { amount: "10", currency: "USD", capturedAt: "2026-07-14T00:00:00.000Z" }, options: {}, stock: true }],
  optionValues: {},
  purchasableCombinations: [{}],
  images: [{ sourceUrl: "https://img.test/p1.webp" }],
  audit: { capturedAt: "2026-07-14T00:00:00.000Z", rightsStatus: "unverified-research-only", reviewStatus: "accepted", rejectionReasons: [] },
  provenance: { sourceMerchant: "Shop", sourceProductUrl: "https://shop.test/products/p1", capturedAt: "2026-07-14T00:00:00.000Z" },
});

describe("candidate image pipeline", () => {
  it("keeps accepted private images and records their audit metadata", async () => {
    const result = await auditCandidateImages(record(), {
      destination: ".candidate-catalog/images/p1",
      auditImage: async () => ({
        status: "accepted", reasons: [], sha256: "abc",
        localPath: ".candidate-catalog/images/p1/image.webp",
        dimensions: { width: 1600, height: 1600 }, format: "webp",
      }),
    });
    expect(result.images[0]).toMatchObject({
      localPath: ".candidate-catalog/images/p1/image.webp",
      audit: { status: "accepted", results: [] },
    });
  });

  it("rejects a candidate when no image passes", async () => {
    const result = await auditCandidateImages(record(), {
      destination: ".candidate-catalog/images/p1",
      auditImage: async () => ({ status: "flagged", reasons: ["insufficient-resolution"] }),
    });
    expect(result.audit.reviewStatus).toBe("rejected");
    expect(result.audit.rejectionReasons).toContain("no-accepted-images");
  });

  it("spaces image audits to the same host by at least 1500ms", async () => {
    const candidate = record();
    candidate.images = [
      { sourceUrl: "https://paced-images.example/one.webp" },
      { sourceUrl: "https://paced-images.example/two.webp" },
    ];
    let time = 10_000;
    const starts: number[] = [];
    const sleeps: number[] = [];
    await auditCandidateImages(candidate, {
      destination: ".candidate-catalog/images/paced",
      requestTiming: {
        now: () => time,
        sleep: async (milliseconds) => { sleeps.push(milliseconds); time += milliseconds; },
      },
      auditImage: async (image) => {
        starts.push(time);
        return {
          status: "accepted", reasons: [],
          localPath: `.candidate-catalog/images/paced/${new URL(image.sourceUrl).pathname.split("/").pop()}`,
          dimensions: { width: 1600, height: 1600 },
        };
      },
    });
    expect(starts).toEqual([10_000, 11_500]);
    expect(sleeps).toEqual([1_500]);
  });
});
