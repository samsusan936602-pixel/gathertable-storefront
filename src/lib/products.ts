import rawProducts from "@/data/products.json";
import type { CategorySlug, ConsumerProduct, Product, ProductVariant } from "@/types/catalog";
import { sanitizeConsumerText, slugify } from "@/lib/catalog";

export { categories } from "@/lib/categories";

const fallback = "/images/hero-game-night.webp";

function presentationCategory(product: Product, index: number): CategorySlug {
  const title = product.title.toLowerCase();
  if (/card|deck/.test(title)) return "card-game-tools";
  if (/token|dry-erase/.test(title)) return "game-night";
  if (/storage|organizer|display|travel bag/.test(title)) return index % 2 ? "miniature-gaming" : "game-night";
  if (/bag|character|campaign/.test(title)) return "rpg-accessories";
  if (index % 11 === 0) return "rpg-accessories";
  if (index % 13 === 0) return "card-game-tools";
  return "dice-accessories";
}

function sanitizeImagePath(image: string) {
  return sanitizeConsumerText(image.replace(/cthulhu/gi, "eldritch"));
}

function sanitizedStrings(values: string[], fallbackValues: string[]) {
  return (values.length ? values : fallbackValues).map(sanitizeConsumerText);
}

function sanitizedSpecs(specs: Record<string, string>) {
  const values = Object.keys(specs).length
    ? specs
    : { "Designed for": "Tabletop game nights", Care: "Wipe clean", "Ships from": "United States" };
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => [sanitizeConsumerText(key), sanitizeConsumerText(value)]),
  );
}

function sanitizedVariants(variants: ProductVariant[], sku:string, price:number) {
  const values = variants.length
    ? variants
    : [{ id: "single", sku, options: {}, price, available: true }];
  return values.map((variant) => ({
    id: sanitizeConsumerText(variant.id),
    sku: sanitizeConsumerText(variant.sku),
    options: Object.fromEntries(Object.entries(variant.options).map(([name,value])=>[sanitizeConsumerText(name),sanitizeConsumerText(value)])),
    price: variant.price,
    compareAtPrice: variant.compareAtPrice,
    available: variant.available,
    image: variant.image?sanitizeImagePath(variant.image):undefined,
  }));
}

const categoryDescriptions: Record<CategorySlug, string> = {
  "dice-accessories": "Listed in our Dice Accessories collection.",
  "card-game-tools": "Listed in our Card Game Tools collection.",
  "game-night": "Listed in our Game Night collection.",
  "miniature-gaming": "Listed in our Miniature Gaming collection.",
  "rpg-accessories": "Listed in our RPG Accessories collection.",
};

function assertUniqueIdentity(catalog: ConsumerProduct[]) {
  for (const field of ["id", "slug"] as const) {
    const seen = new Set<string>();
    for (const product of catalog) {
      if (seen.has(product[field])) {
        throw new Error(`Duplicate consumer product ${field}: "${product[field]}"`);
      }
      seen.add(product[field]);
    }
  }
}

const normalizedProducts: ConsumerProduct[] = (rawProducts as unknown as Product[]).map((raw, index) => {
  const title = sanitizeConsumerText(raw.title);
  const materialFallback = /wood|bamboo/i.test(title) ? "Wood" : /velvet|cotton/i.test(title) ? "Textile" : "Game-safe composite";
  const colorFallback = title.match(/Blue|Gray|Green|Red|Purple|Black|Brown/i)?.[0] || "Natural";
  const category = presentationCategory(raw, index);
  const materials = sanitizedStrings(raw.materials, [materialFallback]);

  return {
    id: sanitizeConsumerText(raw.id),
    slug: slugify(title),
    sku: sanitizeConsumerText(raw.sku),
    title,
    description: categoryDescriptions[category],
    category,
    price: Math.min(12999, Math.max(1299, raw.price || 2499)),
    compareAtPrice: raw.compareAtPrice,
    images: raw.images.length ? raw.images.map(sanitizeImagePath) : [fallback],
    materials,
    colors: sanitizedStrings(raw.colors, [colorFallback]),
    specs: sanitizedSpecs(raw.specs),
    options: (raw.options??[]).map(option=>({name:sanitizeConsumerText(option.name),values:option.values.map(sanitizeConsumerText)})),
    variants: sanitizedVariants(raw.variants, sanitizeConsumerText(raw.sku), Math.min(12999, Math.max(1299, raw.price || 2499))),
    featured: raw.featured,
    badge: index < 4 ? "Best seller" : index % 9 === 0 ? "New" : undefined,
  };
});

const documentedFamilies = [
  { title: "3 in 1 Dice Container with Tray, Tower, and Storage", choices: [["4808","Blue"],["4809","Gray"],["4811","Purple"],["4810","Red"]] },
  { title: "Magnetic Hexagon Dice Tray", choices: [["5056","Black"],["5058","Brown"],["5059","Cyan"],["5061","Purple"],["5060","Red"]] },
  { title: "Set of Two Folding Hexagon Dice Trays", choices: [["4677","Black and Brown"],["4679","Black and Cyan"],["4675","Black and Red"],["4680","Dark Green and Violet"],["4743","Red and Royal Blue"],["4799","Violet and Sky Blue"]] },
] as const;

function consolidateDocumentedFamilies(catalog: ConsumerProduct[]) {
  const familyIds = new Set(documentedFamilies.flatMap((family) => family.choices.map(([id]) => id)));
  const standalone = catalog.filter((product) => !familyIds.has(product.id as never));
  const families = documentedFamilies.map((family) => {
    const members = family.choices.map(([id, value]) => {
      const product = catalog.find((candidate) => candidate.id === id);
      if (!product) throw new Error(`Missing documented variant product ${id}`);
      return { product, value };
    });
    const primary = members[0].product;
    return {
      ...primary,
      title: family.title,
      slug: slugify(family.title),
      sku: primary.sku,
      price: Math.min(...members.map(({ product }) => product.price)),
      images: members.flatMap(({ product }) => product.images),
      colors: members.map(({ value }) => value),
      options: [{ name: "Color", values: members.map(({ value }) => value) }],
      variants: members.map(({ product, value }) => ({
        id: product.id,
        sku: product.sku,
        options: { Color: value },
        price: product.price,
        compareAtPrice: product.compareAtPrice,
        available: true,
        image: product.images[0],
      })),
    } satisfies ConsumerProduct;
  });
  return [...families, ...standalone];
}

export const products: ConsumerProduct[] = consolidateDocumentedFamilies(normalizedProducts);

assertUniqueIdentity(products);

export const getProduct = (slug: string) => products.find((product) => product.slug === slug);
export const featuredProducts = products.slice(0, 8);
