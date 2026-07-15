import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { validatePublicCatalog } from "../scripts/check-public-catalog";

const raw = [{ id: "p1", sku: "SKU-1", price: 2500 }];
const publicCatalog = [{ id: "p1", sku: "SKU-1", title: "Storage Box - New Condition", price: 2500, images: ["/images/products/p1.webp"], materials: [], colors: [], specs: {}, options: [], variants: [] }];
const audit = [{ id: "p1", fields: { price: { basis: "recorded", rationale: "Recorded price." }, sku: { basis: "recorded", rationale: "Recorded SKU." }, category: { basis: "derived", rationale: "Title taxonomy." } } }] as const;

describe("public catalog gate", () => {
  it("accepts a catalog whose recorded fields and audit coverage agree", () => {
    expect(validatePublicCatalog(raw, publicCatalog, audit)).toEqual([]);
  });

  it("detects changed recorded facts, private paths, fallback claims, and missing audit entries", () => {
    const issues = validatePublicCatalog(raw, [{ ...publicCatalog[0], price: 2599, images: ["/preview-assets/p1.webp"], materials: ["Game-safe composite"] }], []);
    expect(issues).toEqual(expect.arrayContaining([
      expect.stringMatching(/audit/i),
      expect.stringMatching(/price/i),
      expect.stringMatching(/private|preview/i),
      expect.stringMatching(/fallback/i),
    ]));
  });

  it("defines one local verification command", async () => {
    const pkg = JSON.parse(await readFile(path.resolve("package.json"), "utf8")) as { scripts: Record<string, string> };
    expect(pkg.scripts.verify).toMatch(/npm test/);
    expect(pkg.scripts.verify).toMatch(/check:catalog-integrity/);
    expect(pkg.scripts.verify).toMatch(/check:production-safeguards/);
  });
});
