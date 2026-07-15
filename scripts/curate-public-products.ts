import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import rawProducts from "../src/data/products.json";
import { sanitizeConsumerText, slugify } from "../src/lib/catalog";
import type { CategorySlug, ConsumerProduct, Product } from "../src/types/catalog";

type Basis = "recorded" | "derived";
type FieldAudit = { basis: Basis; rationale: string };
type AuditEntry = { id: string; fields: Record<string, FieldAudit> };

const colorPattern = /\b(?:black|blue|brown|burgundy|cyan|dark green|gray|green|purple|red|royal blue|sky blue|transparent|violet|white|yellow)\b/gi;
const materials: Array<[RegExp, string]> = [
  [/\bbamboo\b/i, "Bamboo"],
  [/\bwood(?:en)?\b/i, "Wood"],
  [/\bcotton twill\b/i, "Cotton twill"],
  [/\bvelveteen\b/i, "Velveteen"],
  [/\bpolyester velvet\b/i, "Polyester velvet"],
  [/\bvelvet\b/i, "Velvet"],
  [/\b(?:pu faux leather|faux pu leather|pu leather|faux leather)\b/i, "PU faux leather"],
  [/\bacrylic\b/i, "Acrylic"],
  [/\beva\b/i, "EVA"],
  [/\bplastic\b/i, "Plastic"],
];

const categoryDescriptions: Record<CategorySlug, string> = {
  "dice-accessories": "Dice accessories selected to keep rolls contained and tabletop pieces organized.",
  "card-game-tools": "Card game tools selected to support organized setup and play.",
  "game-night": "Practical accessories selected for shared tabletop sessions.",
  "miniature-gaming": "Storage and table tools selected for miniature game collections.",
  "rpg-accessories": "Accessories selected for role-playing game sessions and travel.",
};

/**
 * Records admitted through the reviewed 2026-07-15 public import. Their storefront
 * category is the reviewed curation decision recorded on the product record itself,
 * not the legacy title-based taxonomy.
 */
const reviewedImportIds = new Set([
  "FG-GTCT-DGJL-BLK", "FG-DCTRAY-RVS-OUTLNDS", "FG-DCTRAY-RVS-LOSTOUT", "FG-DCTRAY-RVS-RLMMIST", "DCTRAY-PURPLE-ICON",
  "AT-19001", "AT-33706", "AT-33705", "CT-TLSS-35PT-100", "FG-BI-TOME-DLX-BLKGLD", "FG-BI-TOME-BRN", "FG-BI-DRUID-BRN",
  "FG-BI-DRAGON-BRN", "VX-EX02-01BL", "VX-EX02-05MBL", "VX-EX02-02MBK", "VX-ST02-01BK", "VX-ST02-00BK", "VX-EX02-04MBK",
  "VX-EX02-03MBK", "FG-TRY-SHRINE-RED", "FG-GTCT-GRIM", "FG-GTCT-WIZARD-BLU", "FG-GTCT-WIZARD-RED", "FG-GTCT-DGKP-BLK",
  "DIT010", "DIT006", "DIT007", "DIT009", "LDT006", "LDT004", "DIT004", "HLD012", "DIT024", "LDT005", "BF-BFM-CF",
  "BF-BFS-CF", "BF-BFS-PFK3", "BF-BFM-44T", "BF-BFM-15XLM", "BFM-SMT", "AI-CS60-BLU", "TL5043P", "AT-50028", "AT-50011",
  "AT-50014", "AT-50012", "AT-50026", "AT-50029", "AT-50018", "AT-50020", "AT-50016", "AT-50019", "AT-36012", "AT-39331",
  "AT-38212", "AT-10312", "AT-49006",
]);

function categoryFor(title: string): CategorySlug {
  const value = title.toLowerCase();
  if (/card|deck/.test(value)) return "card-game-tools";
  if (/token|dry-erase/.test(value)) return "game-night";
  if (/miniature|display box|organizer|travel bag|storage case/.test(value)) return "miniature-gaming";
  if (/dice bag|character class|campaign/.test(value)) return "rpg-accessories";
  return "dice-accessories";
}

function documentedMaterials(text: string) {
  return materials.filter(([pattern]) => pattern.test(text)).map(([, value]) => value);
}

function documentedColors(title: string) {
  return [...new Set((title.match(colorPattern) ?? []).map((value) => value.replace(/\b\w/g, (letter) => letter.toUpperCase())))];
}

function documentedSpecs(text: string) {
  const specs: Record<string, string> = {};
  const measurement = text.match(/\b(?:approximately\s+)?\d+(?:\.\d+)?\s*(?:inches?|in\.)\s+(?:wide|long|tall|high)(?:\s+and\s+\d+(?:\.\d+)?\s*(?:inches?|in\.)\s+(?:wide|long|tall|high))?/i)
    ?? text.match(/\b\d+(?:\.\d+)?\s*(?:x|×)\s*\d+(?:\.\d+)?(?:\s*(?:x|×)\s*\d+(?:\.\d+)?)?\s*(?:inches?|in\.|cm|mm)\b/i)
    ?? text.match(/\b\d+(?:\.\d+)?[- ]inch\b/i);
  if (measurement) specs.Dimensions = sanitizeConsumerText(measurement[0].trim());
  return specs;
}

function curate(raw: Product): ConsumerProduct {
  const title = sanitizeConsumerText(raw.title);
  const text = sanitizeConsumerText(`${raw.title} ${raw.description}`);
  const category = reviewedImportIds.has(raw.id) ? raw.category : categoryFor(title);
  const recordedMaterials = raw.materials.filter(Boolean).map((value) => sanitizeConsumerText(value));
  const recordedDimensions = raw.specs.Dimensions ? sanitizeConsumerText(raw.specs.Dimensions) : undefined;
  return {
    id: sanitizeConsumerText(raw.id),
    slug: slugify(title),
    sku: sanitizeConsumerText(raw.sku),
    title,
    description: categoryDescriptions[category],
    category,
    price: raw.price,
    compareAtPrice: raw.compareAtPrice,
    images: raw.images.map((image) => sanitizeConsumerText(image.replace(/cthulhu/gi, "eldritch"))),
    materials: recordedMaterials.length ? recordedMaterials : documentedMaterials(text),
    colors: documentedColors(title),
    specs: recordedDimensions ? { Dimensions: recordedDimensions } : documentedSpecs(text),
    options: [],
    variants: [],
    featured: raw.featured,
  };
}

const documentedFamilies = [
  { title: "3 in 1 Dice Container with Tray, Tower, and Storage", choices: [["4808", "Blue"], ["4809", "Gray"], ["4811", "Purple"], ["4810", "Red"]] },
  { title: "Magnetic Hexagon Dice Tray", choices: [["5056", "Black"], ["5058", "Brown"], ["5059", "Cyan"], ["5061", "Purple"], ["5060", "Red"]] },
  { title: "Set of Two Folding Hexagon Dice Trays", choices: [["4677", "Black and Brown"], ["4679", "Black and Cyan"], ["4675", "Black and Red"], ["4680", "Dark Green and Violet"], ["4743", "Red and Royal Blue"], ["4799", "Violet and Sky Blue"]] },
] as const;

function consolidateFamilies(catalog: ConsumerProduct[]) {
  const familyIds = new Set(documentedFamilies.flatMap((family) => family.choices.map(([id]) => id)));
  const standalone = catalog.filter((product) => !familyIds.has(product.id as never));
  const families = documentedFamilies.map((family) => {
    const members = family.choices.map(([id, value]) => {
      const product = catalog.find((candidate) => candidate.id === id);
      if (!product) throw new Error(`Missing documented family member ${id}`);
      return { product, value };
    });
    const primary = members[0].product;
    return {
      ...primary,
      title: family.title,
      slug: slugify(family.title),
      price: Math.min(...members.map(({ product }) => product.price)),
      images: members.flatMap(({ product }) => product.images),
      materials: [...new Set(members.flatMap(({ product }) => product.materials))],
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

function auditEntry(raw: Product): AuditEntry {
  const title = sanitizeConsumerText(raw.title);
  const text = sanitizeConsumerText(`${raw.title} ${raw.description}`);
  const reviewedImport = reviewedImportIds.has(raw.id);
  const recordedMaterials = raw.materials.filter(Boolean);
  const recordedDimensions = Boolean(raw.specs.Dimensions);
  const foundMaterials = recordedMaterials.length ? recordedMaterials : documentedMaterials(text);
  const foundColors = documentedColors(title);
  const foundSpecs = recordedDimensions ? { Dimensions: raw.specs.Dimensions } : documentedSpecs(text);
  return {
    id: raw.id,
    fields: {
      title: { basis: "recorded", rationale: "Sanitized from the recorded product title." },
      price: { basis: "recorded", rationale: "Preserved exactly from the recorded integer-cent price." },
      sku: { basis: "recorded", rationale: "Preserved exactly from the recorded SKU." },
      category: reviewedImport
        ? { basis: "recorded", rationale: `Uses the reviewed public-import category ${raw.category} recorded on the product record.` }
        : { basis: "derived", rationale: `Assigned by the deterministic title taxonomy as ${categoryFor(title)}.` },
      description: { basis: "derived", rationale: "Uses the fixed English description for the assigned storefront category." },
      materials: recordedMaterials.length
        ? { basis: "recorded", rationale: "Preserved from the recorded material fact on the product record." }
        : { basis: foundMaterials.length ? "recorded" : "derived", rationale: foundMaterials.length ? "Extracted from explicit material words in the recorded title or description." : "No supported material statement was found; the public field remains empty." },
      colors: { basis: foundColors.length ? "recorded" : "derived", rationale: foundColors.length ? "Extracted from explicit color words in the recorded title." : "No explicit color was found; the public field remains empty." },
      specs: recordedDimensions
        ? { basis: "recorded", rationale: "The reviewed Dimensions value is preserved from the recorded structured specification facts; other recorded facts remain internal." }
        : { basis: Object.keys(foundSpecs).length ? "recorded" : "derived", rationale: Object.keys(foundSpecs).length ? "Extracted from an explicit numeric measurement in the recorded description." : "No explicit numeric measurement was found; the public field remains empty." },
      variants: { basis: "recorded", rationale: "Only the three documented color families are consolidated; other records remain without variants." },
    },
  };
}

async function main() {
  const input = rawProducts as unknown as Product[];
  const publicCatalog = consolidateFamilies(input.map(curate));
  const audit = input.map(auditEntry);
  await mkdir(path.resolve("docs/catalog-review"), { recursive: true });
  await writeFile(path.resolve("src/data/public-products.json"), `${JSON.stringify(publicCatalog, null, 2)}\n`, "utf8");
  await writeFile(path.resolve("docs/catalog-review/public-catalog-audit.json"), `${JSON.stringify(audit, null, 2)}\n`, "utf8");
}

void main();
