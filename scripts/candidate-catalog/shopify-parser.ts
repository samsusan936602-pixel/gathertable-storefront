import { load } from "cheerio";
import { z } from "zod";

import type { CandidateRecord } from "../../src/types/candidate-catalog";
import { candidateRecordSchema } from "./schema";
import { extractStructuredEvidence, type StructuredEvidenceEntry } from "./structured-evidence";

const text = z.string().trim().min(1);
const sourceSchema = z.object({
  url: z.url(),
  merchant: text,
  currency: z.string().regex(/^[A-Z]{3}$/),
  capturedAt: z.iso.datetime({ offset: true }),
  category: z.enum([
    "card-game-tools",
    "game-night-accessories",
    "rpg-accessories",
    "miniature-gaming-accessories",
    "dice-accessories",
  ]),
}).strict();

const optionSchema = z.object({
  name: text,
  values: z.array(text).min(1),
}).passthrough();

const variantSchema = z.object({
  id: z.union([z.string(), z.number()]).transform(String).pipe(text).optional(),
  sku: text.optional(),
  price: z.union([z.string(), z.number()]),
  available: z.boolean(),
}).catchall(z.unknown());

const imageSchema = z.union([
  z.string().url(),
  z.object({
    id: z.union([z.string(), z.number()]).transform(String).pipe(text).optional(),
    src: z.string().url(),
    alt: z.string().trim().optional(),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
    variant_ids: z.array(z.union([z.string(), z.number()]).transform(String).pipe(text)).optional(),
  }).passthrough(),
]);

const productSchema = z.object({
  id: z.union([z.string(), z.number()]).transform(String).pipe(text),
  title: text,
  body_html: z.string().optional(),
  availability: text.optional(),
  options: z.array(optionSchema),
  variants: z.array(variantSchema).min(1),
  images: z.array(imageSchema).min(1),
}).passthrough();

const normalizePrice = (price: string | number): string => {
  const value = String(price);
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) throw new Error(`Malformed Shopify price: ${value}`);
  return value;
};
const unsafeDescriptionPattern = /\b(source|supplier|vendor|shipping|delivery[\s-]+policy|privacy[\s-]+policy|terms[\s-]+of[\s-]+(?:service|use)|returns?|refund|subscription|subscribe|membership)\b/i;
const policyEvidencePattern = /\b(?:privacy|terms|returns?|refunds?|shipping|delivery[\s-]+policy|policy)\b/i;
const isPolicyEntry = (entry: StructuredEvidenceEntry): boolean =>
  (typeof entry.label === "string" && policyEvidencePattern.test(entry.label))
  || (typeof entry.value === "string" && policyEvidencePattern.test(entry.value));

function descriptionAndSpecificationEntries(html?: string) {
  if (!html) return { description: undefined, entries: [] as StructuredEvidenceEntry[] };
  const $ = load(html);
  $("address, article, aside, blockquote, dd, div, dl, dt, fieldset, figcaption, figure, footer, form, h1, h2, h3, h4, h5, h6, header, li, main, nav, ol, p, pre, section, table, tbody, td, tfoot, th, thead, tr, ul").append(" ");
  const observedDescription = $.root().text().replace(/\s+/g, " ").trim() || undefined;
  const description = observedDescription && !unsafeDescriptionPattern.test(observedDescription) ? observedDescription : undefined;
  const entries: StructuredEvidenceEntry[] = [];
  $("li").each((_, item) => {
    const match = $(item).text().match(/^\s*([^:]+?)\s*:\s*(.+?)\s*$/s);
    if (match) entries.push({ label: match[1], value: match[2] });
  });
  $("table tr").each((_, row) => {
    const cells = $(row).find("th,td").map((__, cell) => $(cell).text()).get();
    if (cells.length >= 2) entries.push({ label: cells[0], value: cells[1] });
  });
  $("dl").each((_, list) => {
    $(list).find("dt").each((__, term) => {
      const definition = $(term).next("dd");
      if (definition.length) entries.push({ label: $(term).text(), value: definition.text() });
    });
  });
  return { description, entries };
}

/** Converts public Shopify product JSON into a complete research-only candidate record. */
export function parseShopifyCandidate(payload: unknown, sourceInput: unknown): CandidateRecord {
  const source = sourceSchema.parse(sourceInput);
  const product = productSchema.parse(payload);
  const isDefaultTitleSentinel = product.options.length === 1
    && product.options[0].name === "Title"
    && product.options[0].values.length === 1
    && product.options[0].values[0] === "Default Title";
  const effectiveOptions = isDefaultTitleSentinel ? [] : product.options;
  const optionNames = effectiveOptions.map(({ name }) => name);
  if (new Set(optionNames).size !== optionNames.length) throw new Error("Shopify option names must be unique");
  effectiveOptions.forEach(({ name, values }) => {
    if (new Set(values).size !== values.length) throw new Error(`Shopify option values must be unique for ${name}`);
  });
  const sourceVariantIds = product.variants.flatMap(({ id }) => id ? [id] : []);
  if (new Set(sourceVariantIds).size !== sourceVariantIds.length) {
    throw new Error("Shopify source variant IDs must be unique");
  }
  const optionValues = Object.fromEntries(effectiveOptions.map(({ name, values }) => [name, values]));

  const variants = product.variants.map((variant, variantIndex) => {
    if (variant.available && !variant.sku) throw new Error(`Purchasable variant ${variantIndex} requires a SKU`);
    const options = Object.fromEntries(effectiveOptions.map(({ name, values }, optionIndex) => {
      const value = variant[`option${optionIndex + 1}`];
      if (typeof value !== "string" || !values.includes(value)) {
        throw new Error(`Variant ${variantIndex} has an inconsistent ${name} option`);
      }
      return [name, value];
    }));

    return {
      ...(variant.id ? { sourceVariantId: variant.id } : {}),
      ...(variant.sku ? { sku: variant.sku } : {}),
      price: { amount: normalizePrice(variant.price), currency: source.currency, capturedAt: source.capturedAt },
      options,
      stock: variant.available,
    };
  });

  const { description, entries } = descriptionAndSpecificationEntries(product.body_html);
  for (const option of effectiveOptions) {
    if (option.name.trim().toLowerCase() === "material" || option.name.trim().toLowerCase() === "size") {
      entries.push({ label: option.name, value: option.values.join(", ") });
    }
  }
  const structuredEvidence = extractStructuredEvidence(entries.filter((entry) => !isPolicyEntry(entry)));
  const record: CandidateRecord = {
    product: {
      candidateId: `shopify:${encodeURIComponent(source.merchant)}:${product.id}`,
      sourceProductId: product.id,
      sourceUrl: source.url,
      sourceMerchant: source.merchant,
      originalTitle: product.title,
      presentationTitle: product.title,
      category: source.category,
      ...(description ? { description } : {}),
      ...structuredEvidence,
      ...(product.availability ? { availabilityText: product.availability } : {}),
    },
    variants,
    optionValues,
    purchasableCombinations: variants.filter(({ stock }) => stock === true).map(({ options }) => options),
    images: product.images.map((image) => {
      if (typeof image === "string") return { sourceUrl: image };
      const hasDimensions = image.width !== undefined && image.height !== undefined;
      if ((image.width === undefined) !== (image.height === undefined)) {
        throw new Error("Shopify image dimensions must include both width and height");
      }
      return {
        sourceUrl: image.src,
        ...(image.id ? { sourceImageId: image.id } : {}),
        ...(image.variant_ids?.length ? { sourceVariantIds: image.variant_ids } : {}),
        ...(image.alt ? { alt: image.alt } : {}),
        ...(hasDimensions ? { dimensions: { width: image.width!, height: image.height! } } : {}),
      };
    }),
    audit: {
      capturedAt: source.capturedAt,
      rightsStatus: "unverified-research-only",
      reviewStatus: "pending",
      rejectionReasons: [],
    },
    provenance: {
      sourceMerchant: source.merchant,
      sourceProductUrl: source.url,
      capturedAt: source.capturedAt,
    },
  };

  return candidateRecordSchema.parse(record);
}
