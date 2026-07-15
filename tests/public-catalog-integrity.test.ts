import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getProducts } from "@/lib/products";

describe("curated public catalog", () => {
  it("preserves recorded prices and does not invent standalone variants or badges", async () => {
    const products = await getProducts();
    const bag = products.find((product) => product.id === "349");
    const classTraySet = products.find((product) => product.id === "4953");

    expect(bag?.price).toBe(255);
    expect(classTraySet?.variants).toEqual([]);
    expect(products.every((product) => product.badge === undefined)).toBe(true);
  });

  it("does not emit former generic fallback claims", async () => {
    const products = await getProducts();
    const serialized = JSON.stringify(products);
    expect(serialized).not.toMatch(/Game-safe composite|Designed for|Wipe clean|Ships from|Best seller|\"New\"/i);
    expect(products.find((product) => product.id === "4953")?.specs.Dimensions).toBe("approximately 8 inches wide and 1.75 inches tall");
    expect(products.find((product) => product.id === "4236")?.specs.Dimensions).toBe("2.5 x 1.625 x 1.625 inches");
  });

  it("keeps an internal field-basis record for every input product", async () => {
    const auditPath = path.resolve("docs/catalog-review/public-catalog-audit.json");
    const inputPath = path.resolve("src/data/products.json");
    const audit = JSON.parse(await readFile(auditPath, "utf8")) as Array<{
      id: string;
      fields: Record<string, { basis: "recorded" | "derived"; rationale: string }>;
    }>;
    const input = JSON.parse(await readFile(inputPath, "utf8")) as Array<{ id: string }>;

    expect(audit).toHaveLength(input.length);
    expect(new Set(audit.map((entry) => entry.id)).size).toBe(input.length);
    for (const entry of audit) {
      expect(entry.fields.price.basis).toBe("recorded");
      expect(entry.fields.sku.basis).toBe("recorded");
      expect(entry.fields.category.rationale.length).toBeGreaterThan(0);
    }
  });

  it("keeps Node filesystem access out of the public catalog module", async () => {
    const source = await readFile(path.resolve("src/lib/products.ts"), "utf8");
    expect(source).not.toMatch(/node:fs|node:path|readFileSync|existsSync/);
  });
});
