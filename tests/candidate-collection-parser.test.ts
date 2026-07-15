import { describe, expect, it } from "vitest";
import {
  discoverHtmlProductUrls,
  parseShopifyCollection,
} from "../scripts/candidate-catalog/collection-parser";

const context = {
  url: "https://shop.test/collections/trays/products.json?limit=250",
  merchant: "Shop",
  currency: "USD",
  capturedAt: "2026-07-14T00:00:00.000Z",
  category: "dice-accessories",
};

describe("candidate collection parsers", () => {
  it("converts every Shopify collection product with its canonical product URL", () => {
    const payload = {
      products: [{
        id: 1,
        handle: "walnut-tray",
        title: "Walnut Tray",
        body_html: "<p>Material: Solid walnut</p><p>Dimensions: 12 x 12 inches</p>",
        options: [{ name: "Title", values: ["Default Title"] }],
        variants: [{ id: 11, sku: "WT-1", price: "24.99", available: true }],
        images: [{ src: "https://cdn.shop.test/walnut.jpg", width: 1600, height: 1600 }],
      }],
    };
    const [record] = parseShopifyCollection(payload, context);
    expect(record.product.sourceUrl).toBe("https://shop.test/products/walnut-tray");
    expect(record.variants[0].sku).toBe("WT-1");
  });

  it("discovers unique same-origin HTML product links in document order", () => {
    const html = `<a class="card-title" href="/first/">First</a>
      <a class="card-title" href="https://shop.test/second/">Second</a>
      <a class="card-title" href="/first/">Duplicate</a>
      <a class="card-title" href="https://other.test/nope/">Other</a>`;
    expect(discoverHtmlProductUrls(html, "https://shop.test/list/", ".card-title"))
      .toEqual(["https://shop.test/first/", "https://shop.test/second/"]);
  });

  it("rejects a Shopify collection without handles and an empty HTML selector", () => {
    expect(() => parseShopifyCollection({ products: [{ id: 1 }] }, context)).toThrow();
    expect(() => discoverHtmlProductUrls("<p>none</p>", context.url, ".card-title"))
      .toThrow(/no product links/i);
  });
});
