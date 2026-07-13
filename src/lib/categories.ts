import type { CategorySlug } from "@/types/catalog";

const categoryMetadata = {
  "dice-accessories": { name: "Dice Accessories", short: "Roll better" },
  "card-game-tools": { name: "Card Game Tools", short: "Protect every draw" },
  "game-night": { name: "Game Night", short: "Keep play moving" },
  "miniature-gaming": { name: "Miniature Gaming", short: "Carry the collection" },
  "rpg-accessories": { name: "RPG Accessories", short: "Build your world" },
} satisfies Record<CategorySlug, { name: string; short: string }>;

export const categoryLabels = {
  "dice-accessories": categoryMetadata["dice-accessories"].name,
  "card-game-tools": categoryMetadata["card-game-tools"].name,
  "game-night": categoryMetadata["game-night"].name,
  "miniature-gaming": categoryMetadata["miniature-gaming"].name,
  "rpg-accessories": categoryMetadata["rpg-accessories"].name,
} satisfies Record<CategorySlug, string>;

export const categories: Array<{ slug: CategorySlug; name: string; short: string }> = (
  Object.entries(categoryMetadata) as Array<[CategorySlug, { name: string; short: string }]>
).map(([slug, metadata]) => ({ slug, ...metadata }));
