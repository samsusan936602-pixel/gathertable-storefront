import { describe, expect, it } from "vitest";
import { extractProductLinks, parseProductJsonLd, parseShopifyProduct } from "../scripts/scraper-core";

describe("scraper core", () => {
  it("extracts and deduplicates same-origin product links", () => {
    const html = '<a href="/product/dice-tray/">Tray</a><a href="https://shop.test/product/dice-tray/">Again</a><a href="https://other.test/product/nope">Nope</a>';
    expect(extractProductLinks(html, "https://shop.test/", /\/product\//)).toEqual(["https://shop.test/product/dice-tray/"]);
  });

  it("parses product JSON-LD into a raw product", () => {
    const html = `<script type="application/ld+json">${JSON.stringify({ "@type": "Product", name: "Walnut Dice Tray", sku: "WT-1", image: ["https://shop.test/tray.jpg"], description: "Solid walnut", offers: { price: "39.99", priceCurrency: "USD" } })}</script>`;
    expect(parseProductJsonLd(html, "https://shop.test/product/tray")?.sku).toBe("WT-1");
    expect(parseProductJsonLd(html, "https://shop.test/product/tray")?.price).toBe("$39.99");
  });

  it("parses a Shopify product endpoint with variants and images", () => {
    const raw = parseShopifyProduct({ title: "Token Tray", handle: "token-tray", price: 2997, variants: [{ sku: "TT-1" }], images: [{ src: "//cdn.test/tray.jpg" }], description: "Three pockets" }, "https://shop.test/products/token-tray");
    expect(raw.price).toBe("$29.97");
    expect(raw.imageUrls).toEqual(["https://cdn.test/tray.jpg"]);
  });
});
