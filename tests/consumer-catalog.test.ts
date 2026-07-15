import { describe, expect, it } from "vitest";
import { getProducts } from "@/lib/products";
import rawProducts from "@/data/products.json";
import { containsProtectedTerm, sanitizeConsumerText } from "@/lib/catalog";

const products = await getProducts();

describe("consumer catalog", () => {
  const approvedDescriptions = new Set([
    "Dice accessories selected to keep rolls contained and tabletop pieces organized.",
    "Card game tools selected to support organized setup and play.",
    "Practical accessories selected for shared tabletop sessions.",
    "Storage and table tools selected for miniature game collections.",
    "Accessories selected for role-playing game sessions and travel.",
  ]);
  it("does not expose source metadata", () => {
    const serialized = JSON.stringify(products);
    expect(serialized).not.toContain("temporary-source");
    expect(serialized).not.toContain("dicegamedepot.com");
    expect(serialized).not.toContain("darkwoodgaming.com");
  });

  it("does not serialize nontrivial raw scraped descriptions into the consumer catalog", () => {
    const serialized = JSON.stringify(products);
    const rawDescriptions = rawProducts
      .map((product) => product.description?.trim())
      .filter((description): description is string => Boolean(description && description.length >= 20));

    expect(rawDescriptions.length).toBeGreaterThan(0);
    for (const description of rawDescriptions) {
      const jsonFragment = JSON.stringify(description).slice(1, -1);
      expect(serialized).not.toContain(jsonFragment);
    }
  });

  it("uses only approved category-level descriptions without inferred material claims", () => {
    for (const product of products) {
      expect(approvedDescriptions.has(product.description)).toBe(true);
      expect(product.description).not.toMatch(/wood|textile|composite|acrylic|velvet|cotton|finish|smooth|quality/i);
    }
  });

  it("contains no protected terms in consumer strings", () => {
    expect(containsProtectedTerm(JSON.stringify(products))).toBe(false);
  });

  it.each([
    ["D&D", /\bd\s*&\s*d\b/i],
    ["D&amp;D", /\bd\s*&amp;\s*d\b/i],
    ["DnD", /\bdnd\b/i],
    ["Dungeons and Dragons", /dungeons\s+and\s+dragons/i],
    ["Pokémon", /pokémon/i],
    ["Pokemon", /pokemon/i],
    ["Magic: The Gathering", /magic:\s*the\s*gathering/i],
    ["Warhammer 40,000", /warhammer(?:\s*40,?000)?/i],
  ])("does not serialize the protected variant %s", (_label, pattern) => {
    expect(JSON.stringify(products)).not.toMatch(pattern);
  });

  it.each([
    ["D&D", /\bd\s*&\s*d\b/i],
    ["D&amp;D", /\bd\s*&amp;\s*d\b/i],
    ["DnD", /\bdnd\b/i],
    ["Dungeons and Dragons", /dungeons\s+and\s+dragons/i],
    ["Pokémon", /pokémon/i],
    ["Pokemon", /pokemon/i],
    ["Magic: The Gathering", /magic:\s*the\s*gathering/i],
    ["Warhammer 40,000", /warhammer(?:\s*40,?000)?/i],
    ["PokemonGo", /pokemon/i],
    ["PokémonGo", /pokémon/i],
    ["warhammers", /warhammer/i],
    ["Cthulhus", /cthulhu/i],
    ["DnDTools", /dnd/i],
    ["D&D-compatible", /d\s*&\s*d/i],
    ["DungeonsAndDragons", /dungeonsanddragons/i],
    ["Magic : The Gathering", /magic\s*:\s*the\s*gathering/i],
  ])("detects and sanitizes the protected input %s", (value, protectedPattern) => {
    expect(containsProtectedTerm(value)).toBe(true);
    expect(sanitizeConsumerText(value)).not.toMatch(protectedPattern);
  });

  it.each(["magic", "magical", "a magical gathering"])("allows the ordinary phrase %s", (value) => {
    expect(containsProtectedTerm(value)).toBe(false);
    expect(sanitizeConsumerText(value)).toBe(value);
  });

  it("decodes common named and numeric HTML entities in consumer text", () => {
    expect(
      sanitizeConsumerText(
        "One&mdash;two&ndash;three &lsquo;four&rsquo; &ldquo;five&rdquo; &frac12; &#39; &#x26;",
      ),
    ).toBe("One—two–three ‘four’ “five” ½ ' &");
    expect(JSON.stringify(products)).not.toMatch(/&(?:mdash|ndash|rsquo|ldquo|rdquo|frac12|#\d+|#x[\da-f]+);/i);
  });

  it("has unique product IDs and slugs", () => {
    expect(new Set(products.map((product) => product.id)).size).toBe(products.length);
    expect(new Set(products.map((product) => product.slug)).size).toBe(products.length);
  });
});
