import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { presentCandidate } from "@/lib/candidate-products";
import type { CandidateRecord } from "@/types/candidate-catalog";
import type { ConsumerProduct, ProductVariant } from "@/types/catalog";
import { candidateRecordSchema } from "../../../scripts/candidate-catalog/schema";

function candidatePrice(amount: string) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value < 0) throw new Error("Invalid candidate price");
  return Math.round(value * 100);
}

function previewProduct(candidate: CandidateRecord): ConsumerProduct {
  const safeCandidate = {
    ...candidate,
    images: candidate.images.map((image) => {
      if (!image.localPath || image.localPath.startsWith("/")) return image;
      const root = resolve(".candidate-catalog", "images");
      const absolute = resolve(image.localPath);
      if (absolute !== root && !absolute.startsWith(`${root}/`) && !absolute.startsWith(`${root}\\`)) throw new Error("Candidate image is outside the private image root");
      return { ...image, localPath: `/preview-assets/${absolute.slice(root.length).replace(/^[\\/]+/, "").split("\\").join("/")}` };
    }),
  } as CandidateRecord;
  const presented = presentCandidate(safeCandidate);
  const variants: ProductVariant[] = presented.variants.map((variant) => ({
    id: variant.id,
    sku: variant.sku ?? presented.sku,
    options: variant.options,
    price: candidatePrice(variant.price.amount),
    available: variant.available,
  }));
  const material = presented.specs.Material;
  const colors = presented.options.find((option) => /color/i.test(option.name))?.values ?? [];
  const category = presented.category === "game-night-accessories" ? "game-night" : presented.category === "miniature-gaming-accessories" ? "miniature-gaming" : presented.category;
  return {
    id: presented.id,
    slug: presented.slug,
    sku: presented.sku,
    title: presented.title,
    description: presented.description ?? "",
    category,
    price: variants[0]?.price ?? 0,
    images: presented.images,
    materials: material ? [material] : [],
    colors,
    specs: presented.specs,
    options: presented.options,
    variants,
  };
}

function assertUniqueIdentity(catalog: ConsumerProduct[]) {
  for (const field of ["id", "slug"] as const) {
    const seen = new Set<string>();
    for (const product of catalog) {
      if (seen.has(product[field])) throw new Error(`Duplicate private candidate product ${field}: "${product[field]}"`);
      seen.add(product[field]);
    }
  }
}

export function loadPrivateCandidateCatalog(recordsFile = ".candidate-catalog/records.json"): ConsumerProduct[] {
  const recordsPath = resolve(recordsFile);
  if (!existsSync(recordsPath)) throw new Error(`Private candidate records are missing: ${recordsPath}`);
  const parsed: unknown = JSON.parse(readFileSync(recordsPath, "utf8"));
  const records = Array.isArray(parsed) ? parsed : parsed && typeof parsed === "object" && Array.isArray((parsed as { records?: unknown }).records) ? (parsed as { records: unknown[] }).records : null;
  if (!records) throw new Error("Private candidate records are malformed");
  const candidates = records
    .map((record) => candidateRecordSchema.parse(record))
    .filter((record) => record.audit.reviewStatus === "accepted");
  if (candidates.length === 0) throw new Error("Private candidate records contain no accepted audit records");
  const products = candidates.map(previewProduct);
  assertUniqueIdentity(products);
  return products;
}
