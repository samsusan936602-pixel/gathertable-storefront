import { load } from "cheerio";
import { z } from "zod";
import type { CandidateRecord } from "../../src/types/candidate-catalog";
import { candidateRecordSchema } from "./schema";
import { isReviewedEnglishConsumerText } from "./product-audit";
import { extractStructuredEvidence, type StructuredEvidenceEntry } from "./structured-evidence";

const text = (value: unknown): string | undefined => typeof value === "string" && value.trim() ? value.trim() : undefined;
const sourceSchema = z.object({ url: z.url(), merchant: z.string().trim().min(1), currency: z.string().regex(/^[A-Z]{3}$/), capturedAt: z.iso.datetime({ offset: true }), category: z.enum(["card-game-tools", "game-night-accessories", "rpg-accessories", "miniature-gaming-accessories", "dice-accessories"]) }).strict();
const price = (value: unknown): string => {
  const v = String(value ?? "").trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(v)) throw new Error(`Malformed product price: ${v}`);
  return v;
};
const unsafeDescriptionPattern = /\b(source|supplier|vendor|shipping|delivery[\s-]+policy|privacy[\s-]+policy|terms[\s-]+of[\s-]+(?:service|use)|returns?|refund|subscription|subscribe|membership)\b/i;
const policyEvidencePattern = /\b(?:privacy|terms|returns?|refunds?|shipping|delivery[\s-]+policy|policy)\b/i;
const isPolicyEntry = (entry: StructuredEvidenceEntry): boolean =>
  (typeof entry.label === "string" && policyEvidencePattern.test(entry.label))
  || (typeof entry.value === "string" && policyEvidencePattern.test(entry.value));
const normalizeAvailability = (value: string): string => value.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
const negativeAvailabilityPattern = /\b(out[\s/_-]*of[\s/_-]*stock|sold[\s/_-]*out|discontinued|unavailable|back[\s/_-]*order|not[\s/_-]*(?:available|(?:currently[\s/_-]+)?in[\s/_-]*stock))\b/;
const positiveAvailabilityPattern = /\b(in[\s/_-]*stock|limited[\s/_-]*availability)\b/g;
const availabilityNegators = new Set([
  "not", "never", "no", "without", "hardly", "cannot", "can't", "won't", "isn't", "aren't", "wasn't", "weren't",
  "doesn't", "don't", "didn't", "hasn't", "haven't", "hadn't", "shouldn't", "wouldn't", "couldn't", "unlikely", "rarely",
]);
function availabilityPhraseEvidence(value: string): { positive: boolean; negated: boolean } {
  let positive = false;
  let negated = false;
  const normalized = value.replaceAll("’", "'");
  for (const match of normalized.matchAll(positiveAvailabilityPattern)) {
    const clause = normalized.slice(0, match.index).split(/(?:[;,.:\n!?]|\b(?:but|however|yet)\b)/).at(-1) ?? "";
    const clauseWords = clause.match(/[a-z]+(?:'[a-z]+)?/g) ?? [];
    if (clauseWords.some((word) => availabilityNegators.has(word))) negated = true;
    else positive = true;
  }
  return { positive, negated };
}
const stockFromAvailability = (availability?: string): boolean | undefined => {
  if (!availability) return undefined;
  const normalized = normalizeAvailability(availability);
  const evidence = availabilityPhraseEvidence(normalized);
  if (evidence.positive) return true;
  if (evidence.negated || negativeAvailabilityPattern.test(normalized)) return false;
  return undefined;
};

function jsonLdProduct($: ReturnType<typeof load>): Record<string, unknown> | undefined {
  for (const node of $("script[type='application/ld+json']").toArray()) {
    try {
      const parsed = JSON.parse($(node).text());
      const candidates = Array.isArray(parsed) ? parsed : [parsed, ...(Array.isArray(parsed?.["@graph"]) ? parsed["@graph"] : [])];
      const product = candidates.find((entry) => {
        if (!entry) return false;
        const types = Array.isArray(entry["@type"]) ? entry["@type"] : [entry["@type"]];
        return types.includes("Product") || types.includes("ProductGroup");
      });
      if (product) return product;
    } catch { /* malformed JSON-LD is handled by fallback or rejected below */ }
  }
  return undefined;
}

/** Parse a public product HTML page into a strict, research-only candidate record. */
export function parseHtmlCandidate(html: string, sourceInput: unknown): CandidateRecord {
  const source = sourceSchema.parse(sourceInput);
  const $ = load(html);
  const product = jsonLdProduct($);
  const title = text(product?.name) ?? text($("[data-product-title], h1").first().text()) ?? text($("meta[property='og:title']").attr("content"));
  const sourceProductId = text(product?.productID) ?? text(product?.productId) ?? text(product?.sku) ?? text($("[data-product-id]").attr("data-product-id"));
  const sourceSku = text(product?.sku);
  if (!product && !sourceProductId) throw new Error("Unsupported product page: no structured product identity");
  if (!title || !sourceProductId) throw new Error("Product page requires stable identity and title");

  const rawOffers = product?.offers;
  if (rawOffers && !Array.isArray(rawOffers) && (rawOffers as Record<string, unknown>)["@type"] === "AggregateOffer") throw new Error("AggregateOffer price ranges are unsupported");
  const offers = Array.isArray(rawOffers) ? rawOffers : rawOffers ? [rawOffers] : [];
  if (offers.some((offer: unknown) => (offer as Record<string, unknown>)?.["@type"] === "AggregateOffer")) throw new Error("AggregateOffer price ranges are unsupported");
  if (!offers.length) {
    const observedCurrency = text($("meta[property='product:price:currency']").first().attr("content"));
    const variantNodes = $("[data-product-variant]").toArray();
    if (variantNodes.length) {
      for (const node of variantNodes) {
        const attrs = $(node).attr() ?? {};
        const htmlSku = text(attrs["data-sku"]);
        const htmlPrice = text(attrs["data-price"]);
        if (!htmlSku || !htmlPrice) throw new Error("Incomplete HTML variant");
        const additionalProperty = Object.entries(attrs).filter(([key]) => key.startsWith("data-option-")).map(([key, value]) => ({ name: key.slice(12), value }));
        offers.push({ price: htmlPrice, priceCurrency: observedCurrency, sku: htmlSku, availability: text(attrs["data-availability"]), additionalProperty });
      }
    } else {
      const htmlPrice = text($("[data-product-price], meta[property='product:price:amount']").first().attr("content")) ?? text($("[data-product-price]").first().text());
      const htmlSku = text($("[data-product-sku]").first().attr("data-product-sku")) ?? text($("[data-product-sku]").first().text()) ?? sourceSku;
      if (!htmlPrice || !htmlSku) throw new Error("No usable purchasable SKU and price");
      offers.push({ price: htmlPrice, priceCurrency: observedCurrency, sku: htmlSku, availability: undefined });
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const variants = offers.map((offer: any, index: number) => {
    const sku = text(offer?.sku) ?? (offers.length === 1 ? text(product?.sku) : undefined);
    const availability = text(offer?.availability);
    const stock = stockFromAvailability(availability);
    const observedCurrency = text(offer?.priceCurrency);
    if (!observedCurrency) throw new Error("Offer requires an observed currency");
    if (observedCurrency !== source.currency) throw new Error("Offer currency does not match source currency");
    if (stock && !sku) throw new Error(`Purchasable variant ${index} requires a SKU`);
    const optionEntries: unknown[] = Array.isArray(offer?.additionalProperty) ? offer.additionalProperty : [];
    const options = Object.fromEntries(optionEntries.map((entry) => {
      const value = entry as Record<string, unknown>;
      return [text(value.name), text(value.value)] as const;
    }).filter((pair): pair is [string, string] => !!pair[0] && !!pair[1]));
    return { ...(sku ? { sku } : {}), price: { amount: price(offer?.price ?? offer?.lowPrice), currency: observedCurrency, capturedAt: source.capturedAt }, options, ...(stock === undefined ? {} : { stock }) };
  });
  const optionValues: Record<string, string[]> = {};
  for (const variant of variants) for (const [name, value] of Object.entries(variant.options)) {
    optionValues[name] ??= [];
    if (!optionValues[name].includes(value)) optionValues[name].push(value);
  }
  const purchasableCombinations = variants.filter((variant) => variant.stock === true).map((variant) => variant.options);
  const observedDescription = text(product?.description) ?? text($("[data-product-description], .product-description").first().text());
  const description = observedDescription
    && !unsafeDescriptionPattern.test(observedDescription)
    && isReviewedEnglishConsumerText(observedDescription)
    ? observedDescription
    : undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const images = (Array.isArray(product?.image) ? product.image : product?.image ? [product.image] : $("[data-product-image]").map((_, el) => $(el).attr("src")).get()).map((image: any) => typeof image === "string" ? image : image?.url).filter((value: unknown): value is string => !!text(value));
  if (!images.length) throw new Error("Product page requires at least one image");
  const specificationEntries: StructuredEvidenceEntry[] = [];
  const additionalProperties = Array.isArray(product?.additionalProperty) ? product.additionalProperty : product?.additionalProperty ? [product.additionalProperty] : [];
  for (const property of additionalProperties) {
    const entry = property as Record<string, unknown>;
    const propertyTypes = Array.isArray(entry["@type"]) ? entry["@type"] : [entry["@type"]];
    if (propertyTypes.includes("PropertyValue")) specificationEntries.push({ label: entry.name, value: entry.value });
  }
  $(".product-specifications tr, [data-product-specifications] tr").each((_, row) => {
    const cells = $(row).find("th,td").map((__, cell) => $(cell).text()).get();
    if (cells.length >= 2) specificationEntries.push({ label: cells[0], value: cells[1] });
  });
  $("dl").each((_, list) => {
    $(list).find("dt").each((__, term) => {
      const definition = $(term).next("dd");
      if (definition.length) specificationEntries.push({ label: $(term).text(), value: definition.text() });
    });
  });
  $("[data-product-field]").each((_, field) => {
    specificationEntries.push({ label: $(field).attr("data-product-field"), value: $(field).text() });
  });
  const productDescriptionSelector = [
    "[data-product-description]",
    ".product-description",
    ".product-info__description",
    ".product-detail-description-text",
    "at-rte.rte",
  ].join(",");
  const explicitLabelSelector = "strong,b,span[style*='font-weight']";
  const observedEntries = new Set<string>();
  const addObservedEntry = (label: unknown, value: unknown) => {
    const normalizedLabel = text(label)?.replace(/\s+/g, " ");
    const normalizedValue = text(value)?.replace(/\s+/g, " ");
    if (!normalizedLabel || !normalizedValue) return;
    const key = `${normalizedLabel}\u0000${normalizedValue}`;
    if (observedEntries.has(key)) return;
    observedEntries.add(key);
    specificationEntries.push({ label: normalizedLabel, value: normalizedValue });
  };
  $(productDescriptionSelector).each((_, container) => {
    $(container).find(explicitLabelSelector).each((__, labelNode) => {
      const label = text($(labelNode).text());
      if (!label) return;

      const valueParts: string[] = [];
      let sibling = labelNode.nextSibling;
      while (sibling) {
        if (sibling.type === "tag" && (sibling.name === "br" || $(sibling).is(explicitLabelSelector))) break;
        const part = text($(sibling).text());
        if (part) valueParts.push(part);
        sibling = sibling.nextSibling;
      }
      addObservedEntry(label, valueParts.join(" "));

      if (!/\bcapacity\s*:?$/i.test(label)) return;
      const list = $(labelNode).parent().next("ul,ol");
      list.children("li").each((___, item) => {
        const capacity = text($(item).text())?.replace(/\s+/g, " ");
        if (capacity && /^[^:]{1,120}:\s*\S/.test(capacity)) addObservedEntry("Capacity", capacity);
      });
    });
  });
  const structuredEvidence = extractStructuredEvidence(specificationEntries.filter((entry) => !isPolicyEntry(entry)));
  const explicitAvailability = text(product?.availability);
  const availabilityText = explicitAvailability;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const productRecord: any = { candidateId: `html:${encodeURIComponent(source.merchant)}:${sourceProductId}`, sourceProductId, sourceUrl: source.url, sourceMerchant: source.merchant, originalTitle: title, presentationTitle: title, category: source.category, ...(sourceSku ? { sourceSku } : {}), ...(description ? { description } : {}), ...(availabilityText ? { availabilityText: explicitAvailability } : {}) };
  Object.assign(productRecord, structuredEvidence);
  const record = { product: productRecord, variants, optionValues, purchasableCombinations, images: images.map((sourceUrl) => ({ sourceUrl })), audit: { capturedAt: source.capturedAt, rightsStatus: "unverified-research-only" as const, reviewStatus: "pending" as const, rejectionReasons: [] }, provenance: { sourceMerchant: source.merchant, sourceProductUrl: source.url, capturedAt: source.capturedAt } };
  return candidateRecordSchema.parse(record);
}
