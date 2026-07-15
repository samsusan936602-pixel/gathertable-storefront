import { load } from "cheerio";
import { z } from "zod";

import type { CandidateRecord } from "../../src/types/candidate-catalog";
import { parseShopifyCandidate } from "./shopify-parser";

const collectionSchema = z.object({
  products: z.array(z.object({ handle: z.string().trim().min(1) }).passthrough()),
}).strict();

type SourceContext = {
  url: string;
  merchant: string;
  currency: string;
  capturedAt: string;
  category: string;
};

export function parseShopifyCollection(
  payload: unknown,
  source: SourceContext,
): CandidateRecord[] {
  const collection = collectionSchema.parse(payload);
  const origin = new URL(source.url).origin;
  return collection.products.map((product) => parseShopifyCandidate(product, {
    ...source,
    url: new URL(`/products/${product.handle}`, origin).toString(),
  }));
}

export function discoverHtmlProductUrls(
  html: string,
  listingUrl: string,
  selector: string,
): string[] {
  const $ = load(html);
  const origin = new URL(listingUrl).origin;
  const urls = $(selector).toArray().flatMap((node) => {
    const href = $(node).is("a") ? $(node).attr("href") : $(node).find("a").first().attr("href");
    if (!href) return [];
    const url = new URL(href, listingUrl);
    return url.origin === origin ? [url.toString()] : [];
  });
  const unique = [...new Set(urls)];
  if (unique.length === 0) throw new Error("Collection contains no product links");
  return unique;
}
