export type CategorySlug = "dice-accessories" | "card-game-tools" | "game-night" | "miniature-gaming" | "rpg-accessories";

export type ProductOption = { name: string; values: string[] };
export type ProductVariant = {
  id: string;
  sku: string;
  options: Record<string, string>;
  price: number;
  compareAtPrice?: number;
  available: boolean;
  image?: string;
};
export type ProductSource = { url: string; capturedAt: string; status: "temporary-source" };

export type Product = {
  id: string;
  slug: string;
  sku: string;
  title: string;
  description: string;
  category: CategorySlug;
  price: number;
  compareAtPrice?: number;
  images: string[];
  materials: string[];
  colors: string[];
  specs: Record<string, string>;
  options: ProductOption[];
  variants: ProductVariant[];
  featured?: boolean;
  badge?: string;
  source: ProductSource;
};

export type ConsumerProduct = Pick<
  Product,
  | "id" | "slug" | "sku" | "title" | "description" | "category" | "price"
  | "compareAtPrice" | "images" | "materials" | "colors" | "specs" | "options" | "variants"
  | "featured" | "badge"
>;

export type RawProduct = {
  sourceUrl: string;
  title: string;
  price: string;
  sku?: string;
  description?: string;
  imageUrls?: string[];
  category?: CategorySlug;
};
