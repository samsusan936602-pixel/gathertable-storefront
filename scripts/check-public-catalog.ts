import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

type RawRecord = { id: string; sku: string; price: number };
type PublicVariant = { id: string; sku: string; price: number };
type PublicRecord = { id: string; sku: string; price: number; badge?: string; images: string[]; materials: string[]; colors: string[]; specs: Record<string, string>; options: unknown[]; variants: PublicVariant[] };
type AuditRecord = { id: string; fields: Record<string, { basis: "recorded" | "derived"; rationale: string }> };

const privatePattern = /(?:\.candidate-catalog|\/preview-assets\/|rightsStatus|sourceMerchant|temporary-source)/i;
const fallbackPattern = /Game-safe composite|Designed for|Wipe clean|Ships from/i;

export function validatePublicCatalog(raw: readonly RawRecord[], catalog: readonly PublicRecord[], audit: readonly AuditRecord[]) {
  const issues: string[] = [];
  const rawById = new Map(raw.map((record) => [record.id, record]));
  const auditById = new Map(audit.map((record) => [record.id, record]));

  for (const record of raw) {
    const evidence = auditById.get(record.id);
    if (!evidence) issues.push(`Missing audit entry for ${record.id}.`);
    else if (!evidence.fields.price?.rationale || !evidence.fields.sku?.rationale || !evidence.fields.category?.rationale) issues.push(`Incomplete audit rationale for ${record.id}.`);
  }

  for (const product of catalog) {
    const recorded = rawById.get(product.id);
    if (!recorded) issues.push(`Public product ${product.id} has no recorded input.`);
    else {
      if (product.price !== recorded.price) issues.push(`Recorded price changed for ${product.id}.`);
      if (product.sku !== recorded.sku) issues.push(`Recorded SKU changed for ${product.id}.`);
    }
    for (const variant of product.variants) {
      const variantRecord = rawById.get(variant.id);
      if (!variantRecord || variant.price !== variantRecord.price || variant.sku !== variantRecord.sku) issues.push(`Recorded variant facts changed for ${variant.id}.`);
    }
    const serialized = JSON.stringify(product);
    if (privatePattern.test(serialized)) issues.push(`Private preview data appears in public product ${product.id}.`);
    if (fallbackPattern.test(serialized)) issues.push(`Former fallback claim appears in public product ${product.id}.`);
    if (/^(?:Best seller|New)$/i.test(product.badge ?? "")) issues.push(`Former fallback badge appears in public product ${product.id}.`);
  }

  return issues.sort();
}

async function main() {
  const raw = JSON.parse(await readFile(path.resolve("src/data/products.json"), "utf8")) as RawRecord[];
  const catalog = JSON.parse(await readFile(path.resolve("src/data/public-products.json"), "utf8")) as PublicRecord[];
  const audit = JSON.parse(await readFile(path.resolve("docs/catalog-review/public-catalog-audit.json"), "utf8")) as AuditRecord[];
  const issues = validatePublicCatalog(raw, catalog, audit);
  if (issues.length) {
    for (const issue of issues) console.error(issue);
    process.exitCode = 1;
  } else console.log("Public catalog integrity check passed.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) void main();
