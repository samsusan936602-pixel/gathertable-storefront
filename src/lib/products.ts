import publicProducts from "@/data/public-products.json";
import { launchConfig } from "@/config/launch";
import type { ConsumerProduct } from "@/types/catalog";

export { categories } from "@/lib/categories";

function assertUniqueIdentity(catalog: ConsumerProduct[]) {
  for (const field of ["id", "slug"] as const) {
    const seen = new Set<string>();
    for (const product of catalog) {
      if (seen.has(product[field])) throw new Error(`Duplicate consumer product ${field}: "${product[field]}"`);
      seen.add(product[field]);
    }
  }
}

const curatedProducts = publicProducts as ConsumerProduct[];
assertUniqueIdentity(curatedProducts);

export type ProductCatalogOptions = { previewEnabled?: boolean; recordsPath?: string };

export function assertPrivateCandidatePreviewAllowed(nodeEnv = process.env.NODE_ENV) {
  if (nodeEnv === "production") throw new Error("Private candidate preview is disabled in production");
}

export async function getProducts(options: ProductCatalogOptions = {}): Promise<ConsumerProduct[]> {
  const previewEnabled = options.previewEnabled ?? launchConfig.privateCandidatePreview === true;
  if (!previewEnabled) return curatedProducts;
  assertPrivateCandidatePreviewAllowed();
  const { loadPrivateCandidateCatalog } = await import("@/lib/server/private-candidate-preview");
  return loadPrivateCandidateCatalog(options.recordsPath);
}

export async function getProduct(slug: string, options: ProductCatalogOptions = {}) {
  return (await getProducts(options)).find((product) => product.slug === slug);
}
