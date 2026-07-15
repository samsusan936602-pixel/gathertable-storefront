import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { getProducts } from "../src/lib/products";
import { validateLaunchReadiness } from "../src/lib/launch-readiness";
import { launchConfig } from "../src/config/launch";

const root = ".candidate-catalog/preview-tests";
const record = {
  product: { candidateId: "preview-1", sourceProductId: "p1", sourceUrl: "https://example.test/p1", sourceMerchant: "Example", originalTitle: "Walnut Dice Tray", presentationTitle: "Walnut Dice Tray", category: "dice-accessories", sourceSku: "P1", material: "Walnut", description: "A folding tray for tabletop play." },
  variants: [{ sourceVariantId: "v1", sku: "P1", price: { amount: "24.00", currency: "USD", capturedAt: "2026-07-13T10:00:00.000Z" }, options: {}, stock: true }],
  optionValues: {},
  purchasableCombinations: [{}],
  images: [{ sourceUrl: "https://example.test/p1.jpg", localPath: "/images/candidates/p1.jpg", alt: "Walnut dice tray", audit: { status: "accepted", results: ["decoded"] } }],
  audit: { capturedAt: "2026-07-13T10:00:00.000Z", rightsStatus: "unverified-research-only", reviewStatus: "accepted", rejectionReasons: [] },
  provenance: { sourceMerchant: "Example", sourceProductUrl: "https://example.test/p1", capturedAt: "2026-07-13T10:00:00.000Z" },
} as const;

afterEach(async () => { await rm(root, { recursive: true, force: true }); });

describe("local candidate preview", () => {
  it("excludes candidates by default", async () => {
    expect(await getProducts({ previewEnabled: false })).not.toContainEqual(expect.objectContaining({ sku: "P1" }));
  });

  it("loads accepted records only when explicitly enabled outside production", async () => {
    await mkdir(root, { recursive: true });
    const path = `${root}/records.json`;
    await writeFile(path, JSON.stringify([record]));
    expect((await getProducts({ previewEnabled: true, recordsPath: path }))[0]).toMatchObject({ sku: "P1", price: 2400 });
  });

  it("fails closed when records are missing or production preview is requested", async () => {
    await expect(getProducts({ previewEnabled: true, recordsPath: `${root}/missing.json` })).rejects.toThrow(/records are missing/i);
    vi.stubEnv("NODE_ENV", "production");
    await expect(getProducts({ previewEnabled: true })).rejects.toThrow(/disabled in production/i);
    vi.unstubAllEnvs();
  });

  it("rejects malformed and non-accepted candidate records", async () => {
    await mkdir(root, { recursive: true });
    const path = `${root}/records.json`;
    await writeFile(path, JSON.stringify([{ ...record, audit: { ...record.audit, reviewStatus: "flagged" } }]));
    await expect(getProducts({ previewEnabled: true, recordsPath: path })).rejects.toThrow(/accepted audit/i);
    await writeFile(path, JSON.stringify({ nope: true }));
    await expect(getProducts({ previewEnabled: true, recordsPath: path })).rejects.toThrow(/malformed/i);
  });

  it("filters non-accepted records when accepted records are also present", async () => {
    await mkdir(root, { recursive: true });
    const path = `${root}/records.json`;
    const flagged = {
      ...record,
      product: {
        ...record.product,
        candidateId: "preview-flagged",
        sourceProductId: "p2",
        sourceUrl: "https://example.test/p2",
        sourceSku: "P2",
      },
      variants: [{ ...record.variants[0], sourceVariantId: "v2", sku: "P2" }],
      audit: { ...record.audit, reviewStatus: "flagged" },
      provenance: { ...record.provenance, sourceProductUrl: "https://example.test/p2" },
    } as const;
    await writeFile(path, JSON.stringify([record, flagged]));
    const products = await getProducts({ previewEnabled: true, recordsPath: path });
    expect(products).toHaveLength(1);
    expect(products[0].sku).toBe("P1");
  });

  it("blocks launch readiness when the preview flag is enabled", () => {
    const issues = validateLaunchReadiness({ ...launchConfig, privateCandidatePreview: true });
    expect(issues).toEqual(expect.arrayContaining([{ field: "privateCandidatePreview", message: expect.stringMatching(/disable/i) }]));
  });
});
