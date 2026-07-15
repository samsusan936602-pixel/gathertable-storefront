import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { ingestCandidates } from "../scripts/candidate-catalog/ingest";
import { loadCandidateSource, SourceLoadError } from "../scripts/candidate-catalog/source-loader";
import type { CandidateRecord } from "../src/types/candidate-catalog";

const capturedAt = "2026-07-14T00:00:00.000Z";
const allowed = async () => ({
  allowed: true as const,
  reason: "allowed-by-robots" as const,
  robotsUrl: "https://shop.test/robots.txt",
});

const shopifyProduct = (id: number | string, overrides: Record<string, unknown> = {}) => ({
  id,
  handle: `product-${id}`,
  title: `Product ${id}`,
  options: [{ name: "Title", values: ["Default Title"] }],
  variants: [{ id: `${id}-variant`, sku: `SKU-${id}`, price: "10.00", available: true }],
  images: [`https://img.test/${id}.png`],
  ...overrides,
});

const productHtml = (id: string) => `<script type="application/ld+json">${JSON.stringify({
  "@type": "Product",
  productID: id,
  name: `Product ${id}`,
  sku: `SKU-${id}`,
  image: `https://img.test/${id}.png`,
  offers: {
    "@type": "Offer",
    sku: `SKU-${id}`,
    price: "10.00",
    priceCurrency: "USD",
    availability: "InStock",
  },
})}</script>`;

const htmlCollectionSource = {
  id: "html-collection",
  domain: "shop.test",
  url: "https://shop.test/collections/products",
  parser: "html-collection" as const,
  productLinkSelector: ".product-link",
  context: { merchant: "Shop", currency: "USD", category: "dice-accessories" as const },
};

const shopifyCollectionSource = {
  id: "shopify-collection",
  domain: "shop.test",
  url: "https://shop.test/collections/products.json",
  parser: "shopify-collection" as const,
  context: { merchant: "Shop", currency: "USD", category: "dice-accessories" as const },
};

const response = (url: string, body: string) => ({
  url,
  status: 200,
  headers: {},
  body,
  fetchedAt: capturedAt,
  cacheKey: url,
  fromCache: false,
});

const loadedRecord = (id: string): CandidateRecord => ({
  product: {
    candidateId: id,
    sourceProductId: id,
    sourceUrl: `https://shop.test/products/${id}`,
    sourceMerchant: "Shop",
    originalTitle: id,
    presentationTitle: id,
    category: "dice-accessories",
  },
  variants: [{ sku: `SKU-${id}`, price: { amount: "10.00", currency: "USD", capturedAt }, options: {}, stock: true }],
  optionValues: {},
  purchasableCombinations: [{}],
  images: [{ sourceUrl: `https://img.test/${id}.png` }],
  audit: { capturedAt, rightsStatus: "unverified-research-only", reviewStatus: "pending", rejectionReasons: [] },
  provenance: { sourceMerchant: "Shop", sourceProductUrl: `https://shop.test/products/${id}`, capturedAt },
});

describe("loadCandidateSource", () => {
  it("applies an HTML collection limit before any product access or fetch calls", async () => {
    const productUrls = Array.from({ length: 8 }, (_, index) => `https://shop.test/products/${index + 1}`);
    const accessCalls: string[] = [];
    const fetchCalls: string[] = [];
    const result = await loadCandidateSource(htmlCollectionSource, {
      cacheDir: ".candidate-catalog/test-source-loader-limit",
      limit: 5,
      accessCheck: async (url) => {
        accessCalls.push(url);
        return allowed();
      },
      fetcher: async (url) => {
        fetchCalls.push(url);
        const body = url === htmlCollectionSource.url
          ? productUrls.map((productUrl) => `<a class="product-link" href="${productUrl}">Product</a>`).join("")
          : productHtml(url.split("/").at(-1)!);
        return response(url, body);
      },
    });

    expect(result).toMatchObject({ attempted: 5, failures: [] });
    expect(result.records).toHaveLength(5);
    expect(accessCalls).toEqual([htmlCollectionSource.url, ...productUrls.slice(0, 5)]);
    expect(fetchCalls).toEqual([htmlCollectionSource.url, ...productUrls.slice(0, 5)]);
  });

  it("isolates one malformed HTML product among five selected products", async () => {
    const productUrls = Array.from({ length: 5 }, (_, index) => `https://shop.test/products/${index + 1}`);
    const result = await loadCandidateSource(htmlCollectionSource, {
      cacheDir: ".candidate-catalog/test-source-loader-malformed-html",
      accessCheck: allowed,
      fetcher: async (url) => response(url, url === htmlCollectionSource.url
        ? productUrls.map((productUrl) => `<a class="product-link" href="${productUrl}">Product</a>`).join("")
        : url.endsWith("/3") ? "<html>not a product</html>" : productHtml(url.split("/").at(-1)!)),
    });

    expect(result.attempted).toBe(5);
    expect(result.records).toHaveLength(4);
    expect(result.failures).toEqual([{ code: "product-parse-failure" }]);
  });

  it("isolates HTML product access and fetch failures", async () => {
    const urls = ["https://shop.test/products/one", "https://shop.test/products/two", "https://shop.test/products/three"];
    const result = await loadCandidateSource(htmlCollectionSource, {
      cacheDir: ".candidate-catalog/test-source-loader-product-errors",
      accessCheck: async (url) => url.endsWith("/one")
        ? { allowed: false, reason: "disallowed-by-robots", robotsUrl: "https://shop.test/robots.txt" }
        : allowed(),
      fetcher: async (url) => {
        if (url === htmlCollectionSource.url) return response(url, urls.map((productUrl) => `<a class="product-link" href="${productUrl}">Product</a>`).join(""));
        if (url.endsWith("/two")) throw new Error("offline");
        return response(url, productHtml("three"));
      },
    });

    expect(result.attempted).toBe(3);
    expect(result.records).toHaveLength(1);
    expect(result.failures).toEqual([
      { code: "product-access-failure" },
      { code: "product-fetch-failure" },
    ]);
  });

  it("throws on collection access denial before fetching the listing", async () => {
    let fetched = false;
    await expect(loadCandidateSource(htmlCollectionSource, {
      cacheDir: ".candidate-catalog/test-source-loader-denied",
      accessCheck: async () => ({ allowed: false, reason: "disallowed-by-robots", robotsUrl: "https://shop.test/robots.txt" }),
      fetcher: async (url) => {
        fetched = true;
        return response(url, "");
      },
    })).rejects.toThrow(/source-access-denied/);
    expect(fetched).toBe(false);
  });

  it("distinguishes a throwing source access checker from explicit denial", async () => {
    await expect(loadCandidateSource(htmlCollectionSource, {
      cacheDir: ".candidate-catalog/unused",
      accessCheck: async () => { throw new Error("secret access detail"); },
    })).rejects.toEqual(new SourceLoadError("source-access-failure"));
  });

  it("reports collection fetch failures with the safe source code", async () => {
    await expect(loadCandidateSource(htmlCollectionSource, {
      cacheDir: ".candidate-catalog/unused",
      accessCheck: allowed,
      fetcher: async () => { throw new Error("secret fetch detail"); },
    })).rejects.toEqual(new SourceLoadError("source-fetch-failure"));
  });

  it("rejects a collection response whose final URL changes origin or source identity", async () => {
    for (const finalUrl of [
      "https://evil.test/collections/products",
      "https://shop.test/fr/collections/products",
    ]) {
      await expect(loadCandidateSource(htmlCollectionSource, {
        cacheDir: ".candidate-catalog/unused",
        accessCheck: allowed,
        fetcher: async () => response(finalUrl, "<p>must not parse</p>"),
      })).rejects.toEqual(new SourceLoadError("source-fetch-failure"));
    }
  });

  it("rechecks access for a safe same-origin final URL including cached responses", async () => {
    const finalUrl = `${htmlCollectionSource.url}/`;
    const accessCalls: string[] = [];
    await expect(loadCandidateSource(htmlCollectionSource, {
      cacheDir: ".candidate-catalog/unused",
      accessCheck: async (url) => {
        accessCalls.push(url);
        return allowed();
      },
      fetcher: async () => ({ ...response(finalUrl, "<p>No products</p>"), fromCache: true }),
    })).rejects.toEqual(new SourceLoadError("source-structure-failure"));
    expect(accessCalls).toEqual([htmlCollectionSource.url, finalUrl]);
  });

  it.each([
    ["malformed JSON", "{"],
    ["wrong collection shape", JSON.stringify({ products: "not-an-array" })],
  ])("reports %s as a source structure failure", async (_label, body) => {
    await expect(loadCandidateSource(shopifyCollectionSource, {
      cacheDir: ".candidate-catalog/unused",
      accessCheck: allowed,
      fetcher: async (url) => response(url, body),
    })).rejects.toEqual(new SourceLoadError("source-structure-failure"));
  });

  it("reports an HTML collection with no matching links as a source structure failure", async () => {
    await expect(loadCandidateSource(htmlCollectionSource, {
      cacheDir: ".candidate-catalog/unused",
      accessCheck: allowed,
      fetcher: async (url) => response(url, "<p>No products</p>"),
    })).rejects.toEqual(new SourceLoadError("source-structure-failure"));
  });

  it("isolates malformed Shopify siblings and preserves document order", async () => {
    const products = [shopifyProduct(1), shopifyProduct(2, { images: [] }), shopifyProduct(3)];
    const result = await loadCandidateSource(shopifyCollectionSource, {
      cacheDir: ".candidate-catalog/test-source-loader-shopify-siblings",
      accessCheck: allowed,
      fetcher: async (url) => response(url, JSON.stringify({ products })),
    });

    expect(result.attempted).toBe(3);
    expect(result.records.map(({ product }) => product.sourceProductId)).toEqual(["1", "3"]);
    expect(result.failures).toEqual([{ code: "product-parse-failure" }]);
  });

  it("applies the Shopify limit before parsing malformed products", async () => {
    const products = Array.from({ length: 7 }, (_, index) => index === 5
      ? shopifyProduct(index + 1, { images: [] })
      : shopifyProduct(index + 1));
    const result = await loadCandidateSource(shopifyCollectionSource, {
      cacheDir: ".candidate-catalog/test-source-loader-shopify-limit",
      limit: 5,
      accessCheck: allowed,
      fetcher: async (url) => response(url, JSON.stringify({ products })),
    });

    expect(result).toMatchObject({ attempted: 5, failures: [] });
    expect(result.records).toHaveLength(5);
  });

  it("rejects unsafe Shopify handles while preserving valid siblings", async () => {
    const result = await loadCandidateSource(shopifyCollectionSource, {
      cacheDir: ".candidate-catalog/unused",
      accessCheck: allowed,
      fetcher: async (url) => response(url, JSON.stringify({
        products: [shopifyProduct(1, { handle: "../admin?secret" }), shopifyProduct(2)],
      })),
    });

    expect(result.records.map(({ product }) => product.sourceProductId)).toEqual(["2"]);
    expect(result.failures).toEqual([{ code: "product-parse-failure" }]);
  });

  it("supports source.load without requiring an adapter", async () => {
    const records = [loadedRecord("loaded-one"), loadedRecord("loaded-two")];
    const result = await loadCandidateSource({ id: "loaded", domain: "shop.test", load: async () => records }, {
      cacheDir: ".candidate-catalog/test-source-loader-custom",
    });
    expect(result).toEqual({ records, attempted: 2, failures: [] });
  });

  it("stops pulling a custom iterable at the limit and isolates malformed yielded records", async () => {
    let pulled = 0;
    function* records() {
      for (let index = 1; index <= 6; index += 1) {
        pulled += 1;
        yield index === 3 ? ({ nope: true } as unknown as CandidateRecord) : loadedRecord(`loaded-${index}`);
      }
    }
    const result = await loadCandidateSource({ id: "loaded", domain: "shop.test", load: async () => records() }, {
      cacheDir: ".candidate-catalog/unused",
      limit: 5,
    });

    expect(pulled).toBe(5);
    expect(result.attempted).toBe(5);
    expect(result.records.map(({ product }) => product.sourceProductId)).toEqual([
      "loaded-1", "loaded-2", "loaded-4", "loaded-5",
    ]);
    expect(result.failures).toEqual([{ code: "product-parse-failure" }]);
  });

  it.each(["shopify", "html"] as const)("loads a single %s product with attempted one", async (parser) => {
    const url = "https://shop.test/products/one";
    const result = await loadCandidateSource({
      id: `single-${parser}`,
      domain: "shop.test",
      url,
      parser,
      context: { merchant: "Shop", currency: "USD", category: "dice-accessories" },
    }, {
      cacheDir: `.candidate-catalog/test-source-loader-single-${parser}`,
      accessCheck: allowed,
      fetcher: async () => response(url, parser === "shopify" ? JSON.stringify(shopifyProduct(1)) : productHtml("one")),
    });

    expect(result).toMatchObject({ attempted: 1, failures: [] });
    expect(result.records).toHaveLength(1);
  });

  it("reports a single-product parse error as a product failure", async () => {
    const result = await loadCandidateSource({
      id: "single-bad",
      domain: "shop.test",
      url: "https://shop.test/products/bad",
      parser: "shopify",
      context: { merchant: "Shop", currency: "USD", category: "dice-accessories" },
    }, {
      cacheDir: ".candidate-catalog/test-source-loader-single-bad",
      accessCheck: allowed,
      fetcher: async (url) => response(url, "{}"),
    });

    expect(result).toEqual({ records: [], attempted: 1, failures: [{ code: "product-parse-failure" }] });
  });
});

describe("candidate ingestion source loader integration", () => {
  it("retains valid records from a partial collection and scopes fetch cache to outputDir", async () => {
    const outputDir = await mkdtemp(path.join(tmpdir(), "candidate-loader-ingest-"));
    const cacheDirs: string[] = [];
    let includeMalformed = true;
    try {
      const result = await ingestCandidates({
        outputDir,
        sources: [shopifyCollectionSource],
        accessCheck: allowed,
        fetcher: async (url, options) => {
          cacheDirs.push(options?.cacheDir ?? "");
          return response(url, JSON.stringify({ products: [
            shopifyProduct(1),
            includeMalformed ? shopifyProduct(2, { images: [] }) : shopifyProduct(2),
            shopifyProduct(3),
          ] }));
        },
      });

      expect(result.errors).toEqual([{ source: "shopify-collection", domain: "shop.test", message: "product-parse-failure" }]);
      expect(result.records.map(({ product }) => product.sourceProductId)).toEqual(["1", "3"]);
      expect(cacheDirs).toEqual([path.join(outputDir, "cache")]);
      await expect(readFile(path.join(outputDir, "raw", "shopify-collection.json"), "utf8")).rejects.toMatchObject({ code: "ENOENT" });

      includeMalformed = false;
      const retried = await ingestCandidates({
        outputDir,
        sources: [shopifyCollectionSource],
        accessCheck: allowed,
        fetcher: async (url) => response(url, JSON.stringify({ products: [shopifyProduct(1), shopifyProduct(2), shopifyProduct(3)] })),
      });
      expect(retried.errors).toEqual([]);
      expect(JSON.parse(await readFile(path.join(outputDir, "raw", "shopify-collection.json"), "utf8"))).toHaveLength(3);
    } finally {
      await rm(outputDir, { recursive: true, force: true });
    }
  });
});
