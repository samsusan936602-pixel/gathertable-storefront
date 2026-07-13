import { sanitizeConsumerText } from "@/lib/catalog";
import { categories, categoryLabels } from "@/lib/categories";
import type { CategorySlug, ConsumerProduct } from "@/types/catalog";

export type ShopCategory = CategorySlug | "all";
export type ShopSort = "featured" | "low" | "high";
export type ShopState = {
  category: ShopCategory;
  query: string;
  sort: ShopSort;
};

const categorySlugs = new Set<CategorySlug>(categories.map(({ slug }) => slug));
const shopSorts = new Set<ShopSort>(["featured", "low", "high"]);

export function normalizeQuery(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLocaleLowerCase("en-US")
    .replace(/\s+/g, " ");
}

export function parseShopState(searchParams: URLSearchParams): ShopState {
  const category = searchParams.get("category");
  const sort = searchParams.get("sort");

  return {
    category: categorySlugs.has(category as CategorySlug) ? category as CategorySlug : "all",
    query: normalizeQuery(searchParams.get("query") ?? ""),
    sort: shopSorts.has(sort as ShopSort) ? sort as ShopSort : "featured",
  };
}

export function serializeShopState(state: ShopState) {
  const searchParams = new URLSearchParams();
  const query = normalizeQuery(state.query);

  if (state.category !== "all") searchParams.set("category", state.category);
  if (query) searchParams.set("query", query);
  if (state.sort !== "featured") searchParams.set("sort", state.sort);

  return searchParams.toString();
}

function searchableText(product: ConsumerProduct) {
  return normalizeQuery([
    product.title,
    categoryLabels[product.category],
    ...product.materials,
    ...product.colors,
    sanitizeConsumerText(product.description),
  ].join(" "));
}

export function discoverProducts(products: ConsumerProduct[], state: ShopState) {
  const terms = normalizeQuery(state.query).split(" ").filter(Boolean);
  const filtered = products.filter((product) => {
    if (state.category !== "all" && product.category !== state.category) return false;
    const text = searchableText(product);
    return terms.every((term) => text.includes(term));
  });

  if (state.sort === "low") return [...filtered].sort((left, right) => left.price - right.price);
  if (state.sort === "high") return [...filtered].sort((left, right) => right.price - left.price);
  return filtered;
}

export function predictProducts(products: ConsumerProduct[], query: string, limit: number) {
  if (!normalizeQuery(query)) return [];
  const safeLimit = Number.isNaN(limit)
    ? 0
    : Math.min(5, Math.max(0, Number.isFinite(limit) ? Math.floor(limit) : 5));
  return discoverProducts(products, { category: "all", query, sort: "featured" })
    .slice(0, safeLimit);
}
