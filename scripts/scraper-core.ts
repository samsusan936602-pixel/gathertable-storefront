import * as cheerio from "cheerio";
import type { RawProduct } from "../src/types/catalog";

export function extractProductLinks(html: string, baseUrl: string, pattern: RegExp) {
  const $ = cheerio.load(html);
  const origin = new URL(baseUrl).origin;
  const links = new Set<string>();
  $("a[href]").each((_, element) => {
    try {
      const url = new URL($(element).attr("href")!, baseUrl);
      if (url.origin === origin && pattern.test(url.pathname)) {
        url.search = ""; url.hash = "";
        links.add(url.toString());
      }
      pattern.lastIndex = 0;
    } catch { /* ignore malformed links */ }
  });
  return [...links];
}

function findProduct(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object") return undefined;
  if (Array.isArray(value)) {
    for (const item of value) { const result = findProduct(item); if (result) return result; }
    return undefined;
  }
  const object = value as Record<string, unknown>;
  if (object["@type"] === "Product" || (Array.isArray(object["@type"]) && object["@type"].includes("Product"))) return object;
  for (const key of ["@graph", "mainEntity", "itemListElement"]) {
    const result = findProduct(object[key]); if (result) return result;
  }
  return undefined;
}

export function parseProductJsonLd(html: string, sourceUrl: string): RawProduct | undefined {
  const $ = cheerio.load(html);
  let product: Record<string, unknown> | undefined;
  $('script[type="application/ld+json"]').each((_, element) => {
    if (product) return;
    try { product = findProduct(JSON.parse($(element).text())); } catch { /* invalid JSON-LD */ }
  });
  if (!product) return undefined;
  const offerValue = product.offers;
  const offer = Array.isArray(offerValue) ? offerValue[0] as Record<string, unknown> : offerValue as Record<string, unknown> | undefined;
  const imageValue = product.image;
  const images = (Array.isArray(imageValue) ? imageValue : [imageValue]).flatMap((item) => {
    if (typeof item === "string") return [item];
    if (item && typeof item === "object" && typeof (item as Record<string, unknown>).url === "string") return [(item as Record<string, unknown>).url as string];
    return [];
  });
  const price = String(offer?.price ?? offer?.lowPrice ?? "0");
  return {
    sourceUrl,
    title: String(product.name ?? "Untitled accessory"),
    sku: String(product.sku ?? product.mpn ?? ""),
    description: String(product.description ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(),
    price: `$${price}`,
    imageUrls: images,
  };
}

export function parseShopifyProduct(value: Record<string, unknown>, sourceUrl: string): RawProduct {
  const images = Array.isArray(value.images) ? value.images.flatMap((item) => {
    if (typeof item === "string") return [item];
    if (item && typeof item === "object") {
      const src = (item as Record<string, unknown>).src;
      return typeof src === "string" ? [src.startsWith("//") ? `https:${src}` : src] : [];
    }
    return [];
  }) : [];
  const variants = Array.isArray(value.variants) ? value.variants as Array<Record<string, unknown>> : [];
  const cents = Number(value.price ?? variants[0]?.price ?? 0);
  return {
    sourceUrl,
    title: String(value.title ?? "Untitled accessory"),
    sku: String(variants[0]?.sku ?? value.handle ?? ""),
    description: String(value.description ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(),
    price: `$${(cents / 100).toFixed(2)}`,
    imageUrls: images,
  };
}
