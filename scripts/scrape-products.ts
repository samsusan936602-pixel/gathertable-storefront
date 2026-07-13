import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { extractProductLinks, parseProductJsonLd, parseShopifyProduct } from "./scraper-core";
import { normalizeProduct } from "../src/lib/catalog";
import type { CategorySlug, Product } from "../src/types/catalog";

const sources = [
  { url: "https://www.dicegamedepot.com/dice-trays-and-towers/", pattern: /\/(?:[^/]*(?:dice-(?:tray|tower|container|box)|rolling-tray)[^/]*)\/?$/i },
  { url: "https://www.dicegamedepot.com/gaming-supplies-and-accessories/", pattern: /\/(?:[^/]*(?:tray|tower|token|card-case|game-master|battle-map|counter)[^/]*)\/?$/i },
  { url: "https://www.dicegamedepot.com/dice-bags-cases-storage/", pattern: /\/(?:[^/]*(?:dice-bag|dice-case|dice-box|storage)[^/]*)\/?$/i },
  { url: "https://darkwoodgaming.com/", pattern: /\/products\/[a-z0-9-]+\/?$/i },
];

const headers = { "user-agent": "GathertableCatalogBot/1.0 (+temporary storefront catalog; respectful rate limit)", accept: "text/html" };
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function classify(title: string): CategorySlug {
  const value = title.toLowerCase();
  if (/sleeve|card|deck|playmat/.test(value)) return "card-game-tools";
  if (/miniature|paint|brush|figure/.test(value)) return "miniature-gaming";
  if (/gm|rpg|character|map|screen/.test(value)) return "rpg-accessories";
  if (/dice|tower/.test(value)) return "dice-accessories";
  return "game-night";
}

async function downloadImage(url: string, slug: string, index: number) {
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`image ${response.status}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  const output = `/images/products/${slug}-${index + 1}.webp`;
  await sharp(buffer).resize(1200, 1200, { fit: "inside", withoutEnlargement: true }).webp({ quality: 88 }).toFile(path.join(process.cwd(), "public", output));
  return output;
}

async function main() {
  await mkdir(path.join(process.cwd(), "public/images/products"), { recursive: true });
  await mkdir(path.join(process.cwd(), "src/data"), { recursive: true });
  const links: string[] = [];
  for (const source of sources) {
    const response = await fetch(source.url, { headers });
    if (!response.ok) continue;
    links.push(...extractProductLinks(await response.text(), source.url, source.pattern));
  }
  const uniqueLinks = [...new Set(links)].slice(0, 60);
  const products: Product[] = [];
  const errors: Array<{ url: string; error: string }> = [];
  for (const [position, url] of uniqueLinks.entries()) {
    try {
      const response = await fetch(url, { headers });
      let raw = response.ok ? parseProductJsonLd(await response.text(), url) : undefined;
      if ((!raw || !raw.imageUrls?.length) && url.includes("darkwoodgaming.com/products/")) {
        const jsonResponse = await fetch(`${url.replace(/\/$/, "")}.js`, { headers });
        if (jsonResponse.ok) raw = parseShopifyProduct(await jsonResponse.json() as Record<string, unknown>, url);
      }
      if (!raw || !raw.imageUrls?.length) throw new Error("No product JSON-LD or image");
      raw.category = classify(raw.title);
      const product = normalizeProduct(raw);
      product.images = [];
      for (const [index, image] of raw.imageUrls.slice(0, 3).entries()) {
        try { product.images.push(await downloadImage(image, product.slug, index)); } catch { /* retain usable images only */ }
      }
      if (!product.images.length) throw new Error("Image downloads failed");
      product.featured = products.length < 8;
      products.push(product);
      process.stdout.write(`\rCaptured ${position + 1}/${uniqueLinks.length}: ${products.length} products`);
      await wait(350);
    } catch (error) { errors.push({ url, error: error instanceof Error ? error.message : String(error) }); }
  }
  await writeFile(path.join(process.cwd(), "src/data/products.json"), JSON.stringify(products, null, 2));
  await writeFile(path.join(process.cwd(), "src/data/scrape-report.json"), JSON.stringify({ capturedAt: new Date().toISOString(), sources, discovered: uniqueLinks.length, imported: products.length, errors }, null, 2));
  console.log(`\nImported ${products.length} products; ${errors.length} errors.`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
