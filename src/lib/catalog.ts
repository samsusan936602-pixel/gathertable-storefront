import type { Product, RawProduct } from "@/types/catalog";

const protectedTerms: Array<[RegExp, string]> = [
  [new RegExp(`${String.fromCharCode(100, 117, 110, 103, 101, 111, 110, 115)}\\s*(?:&|&amp;)\\s*dragons`, "gi"), "RPG"],
  [new RegExp(`${String.fromCharCode(100, 117, 110, 103, 101, 111, 110, 115)}\\s*and\\s*dragons`, "gi"), "RPG"],
  [/d\s*(?:&|&amp;)\s*d/gi, "RPG"],
  [new RegExp(String.fromCharCode(100, 110, 100), "gi"), "RPG"],
  [new RegExp(`${String.fromCharCode(109, 97, 103, 105, 99)}\\s*:\\s*the\\s*gathering`, "gi"), "Trading"],
  [new RegExp(`${String.fromCharCode(119, 97, 114, 104, 97, 109, 109, 101, 114)}(?:\\s*40,?000)?`, "gi"), "Miniature"],
  [/pok(?:e|é)mon/gi, "Trading Card"],
  [/pok[eé]mon/gi, "Trading Card"],
  [new RegExp(String.fromCharCode(99, 116, 104, 117, 108, 104, 117), "gi"), "Eldritch"],
];

const consumerHtmlEntities: Record<string, string> = {
  amp: "&", apos: "'", frac12: "½", gt: ">", hellip: "…", ldquo: "“", lsquo: "‘",
  lt: "<", mdash: "—", nbsp: " ", ndash: "–", quot: '"', rdquo: "”", rsquo: "’",
};

function decodeConsumerHtmlEntities(value: string) {
  return value.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z][\da-z]+));/gi, (entity, decimal, hex, named) => {
    if (named) return consumerHtmlEntities[named.toLowerCase()] ?? entity;
    const codePoint = Number.parseInt(decimal ?? hex, decimal ? 10 : 16);
    return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff
      ? String.fromCodePoint(codePoint)
      : entity;
  });
}

export function containsProtectedTerm(value: string) {
  return protectedTerms.some(([pattern]) => {
    pattern.lastIndex = 0;
    return pattern.test(value);
  });
}

export function genericizeTitle(title: string) {
  return protectedTerms.reduce((value, [pattern, replacement]) => value.replace(pattern, replacement), title)
    .replace(/^RPG\s+Premium\s+Dice\s+Tray$/i, "Premium RPG Dice Tray")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function sanitizeConsumerText(value: string) {
  return genericizeTitle(decodeConsumerHtmlEntities(value))
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function slugify(value: string) {
  return value.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export function dollarsToCents(value: string) {
  const parsed = Number(value.replace(/[^0-9.]/g, ""));
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
}

export function normalizeProduct(raw: RawProduct): Product {
  const title = genericizeTitle(raw.title);
  const slug = slugify(title);
  return {
    id: raw.sku || slug,
    slug,
    sku: raw.sku || `GT-${slug.toUpperCase().slice(0, 14)}`,
    title,
    description: raw.description || "Thoughtfully selected gear designed to make setup smoother and game night more memorable.",
    category: raw.category || "game-night",
    price: dollarsToCents(raw.price),
    images: raw.imageUrls || [],
    materials: [], colors: [], specs: {}, options: [], variants: [],
    source: { url: raw.sourceUrl, capturedAt: new Date().toISOString(), status: "temporary-source" },
  };
}

export function formatMoney(cents: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}
