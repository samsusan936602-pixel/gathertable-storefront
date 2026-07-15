import type { CandidateRecord } from "../types/candidate-catalog";
import { containsProtectedTerm, sanitizeConsumerText, slugify } from "./catalog";

export type CandidatePresentationVariant = {
  id: string;
  sku?: string;
  options: Record<string, string>;
  price: { amount: string; currency: string };
  available: boolean;
};

export type CandidatePresentationProduct = {
  id: string;
  slug: string;
  sku: string;
  title: string;
  description?: string;
  category: CandidateRecord["product"]["category"];
  specs: Record<string, string>;
  options: Array<{ name: string; values: string[] }>;
  variants: CandidatePresentationVariant[];
  images: string[];
};

const sourceLanguage = /\b(source|merchant|supplier|vendor|wholesale|official|licensed|exclusive|catalog|research|scraped|prototype|sample)\b/i;

function assertSafeText(value: string, label: string) {
  if (containsProtectedTerm(value)) throw new Error(`Protected term in ${label}`);
  if (sourceLanguage.test(value)) throw new Error(`Source term in ${label}`);
  return sanitizeConsumerText(value);
}

function dimensionsText(dimensions: Record<string, string>) {
  return Object.entries(dimensions).map(([key, value]) => `${key}: ${value}`).join(", ");
}

/** Convert an accepted research record into a source-free consumer presentation. */
export function presentCandidate(candidate: CandidateRecord): CandidatePresentationProduct {
  if (candidate.audit.reviewStatus !== "accepted" || candidate.audit.rejectionReasons.length > 0) {
    throw new Error("Candidate must have an accepted audit before presentation");
  }

  const title = assertSafeText(candidate.product.presentationTitle, "title");
  const description = candidate.product.description ? assertSafeText(candidate.product.description, "description") : undefined;
  const images = candidate.images.map((image) => {
    if (!image.localPath || !/^\/(?:images|preview-assets)\//.test(image.localPath) || image.localPath.split("/").includes("..")) throw new Error("Accepted local image is required");
    if (image.audit?.status !== "accepted") throw new Error("Image must have an accepted audit");
    return image.localPath;
  });
  if (images.length === 0) throw new Error("At least one accepted image is required");

  const variants = candidate.variants.map((variant, index) => {
    if (!variant.sku && variant.stock !== false) throw new Error("Purchasable variant requires an observed SKU");
    return {
      id: `${slugify(title)}-${index + 1}`,
      ...(variant.sku ? { sku: variant.sku } : {}),
      options: Object.fromEntries(Object.entries(variant.options).map(([name, value]) => [assertSafeText(name, "option name"), assertSafeText(value, "option value")])),
      price: { amount: variant.price.amount, currency: variant.price.currency },
      available: variant.stock !== false,
    };
  });
  const firstAvailable = variants.find((variant) => variant.available && variant.sku) ?? variants.find((variant) => variant.sku);
  if (!firstAvailable?.sku) throw new Error("At least one observed SKU is required");
  const specs: Record<string, string> = {};
  if (candidate.product.material) specs.Material = assertSafeText(candidate.product.material, "material");
  if (candidate.product.dimensions) specs.Dimensions = assertSafeText(dimensionsText(candidate.product.dimensions), "dimensions");
  if (candidate.product.weight) specs.Weight = assertSafeText(candidate.product.weight, "weight");
  if (candidate.product.packageContents) specs["Package contents"] = assertSafeText(candidate.product.packageContents, "package contents");
  if (candidate.product.care) specs.Care = assertSafeText(candidate.product.care, "care");
  if (candidate.product.delivery) specs.Delivery = assertSafeText(candidate.product.delivery, "delivery");
  if (candidate.product.compatibility) specs.Compatibility = candidate.product.compatibility.map((value) => assertSafeText(value, "compatibility")).join(", ");

  return {
    id: `${slugify(title)}-${firstAvailable.sku.toLowerCase()}`,
    slug: slugify(title),
    sku: firstAvailable.sku,
    title,
    ...(description ? { description } : {}),
    category: candidate.product.category,
    specs,
    options: Object.entries(candidate.optionValues).map(([name, values]) => ({ name: assertSafeText(name, "option name"), values: values.map((value) => assertSafeText(value, "option value")) })),
    variants,
    images,
  };
}
