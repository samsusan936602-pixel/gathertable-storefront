# Private Candidate Catalog Expansion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a source-audited crawler that produces approximately 25 accepted private candidates in each existing storefront category and renders accepted records and images only in an explicit local-development preview.

**Architecture:** Extend the existing candidate ingestion pipeline with collection adapters, configuration-owned category limits, and an injected image-audit stage. Keep all fetched records, caches, reports, and images below ignored `.candidate-catalog/`; expose images through a development-only route whose production check runs before path resolution or filesystem access. Do not modify the curated public catalog or public product assets.

**Tech Stack:** TypeScript, Zod, Cheerio, Sharp, Next.js App Router, Vitest, existing candidate-catalog scripts.

---

## Locked File Scope

Create:

- `scripts/candidate-catalog/collection-parser.ts`
- `scripts/candidate-catalog/image-pipeline.ts`
- `src/lib/server/private-candidate-assets.ts`
- `src/app/preview-assets/[...path]/route.ts`
- `tests/candidate-collection-parser.test.ts`
- `tests/candidate-image-pipeline.test.ts`
- `tests/candidate-preview-assets.test.ts`

Modify:

- `scripts/candidate-catalog/sources.ts`
- `scripts/candidate-catalog/ingest.ts`
- `scripts/candidate-catalog/product-audit.ts`
- `scripts/candidate-catalog/shopify-parser.ts`
- `scripts/audit-candidate-products.ts`
- `scripts/check-production-safeguards.ts`
- `src/lib/server/private-candidate-preview.ts`
- `tests/candidate-ingestion.test.ts`
- `tests/candidate-product-audit.test.ts`
- `tests/candidate-shopify-parser.test.ts`
- `tests/candidate-preview.test.ts`

Private runtime output only:

- `.candidate-catalog/raw/`
- `.candidate-catalog/cache/`
- `.candidate-catalog/images/`
- `.candidate-catalog/records.json`
- `.candidate-catalog/records.json.bak`
- `.candidate-catalog/audit.md`

Explicitly excluded:

- `src/data/public-products.json`
- `public/images/products/`
- all existing public product images and product-card layout files
- checkout, payment, shipping, returns, and merchant configuration

No file may be staged or committed until the user approves the exact staging group after implementation and verification.

### Task 1: Move Category Balancing Into Ingestion Configuration

**Files:**

- Modify: `scripts/candidate-catalog/product-audit.ts`
- Modify: `scripts/candidate-catalog/ingest.ts`
- Modify: `scripts/audit-candidate-products.ts`
- Test: `tests/candidate-product-audit.test.ts`
- Test: `tests/candidate-ingestion.test.ts`

- [ ] **Step 1: Replace the hard-coded product-audit cap test with a responsibility-boundary test**

In `tests/candidate-product-audit.test.ts`, replace `rejects category imbalance at dice accessory cap` with:

```ts
it("leaves category balancing to ingestion", () => {
  const existing = Array.from({ length: 30 }, (_, index) => base({
    candidateId: `existing-${index}`,
    sourceProductId: `existing-${index}`,
    sourceSku: `EXISTING-${index}`,
    sourceUrl: `https://merchant.test/existing-${index}`,
    presentationTitle: `Generic Accessory ${index}`,
  }));
  expect(reasons(base(), existing)).not.toContain("category-imbalance");
});
```

- [ ] **Step 2: Run the focused test and verify it fails**

Run:

```powershell
npm test -- tests/candidate-product-audit.test.ts
```

Expected: FAIL because `auditCandidate` still adds `category-imbalance`.

- [ ] **Step 3: Remove count-based balancing from `auditCandidate`**

Delete `categoryKey`, the category-count block, and the `reasons.push("category-imbalance")` call from `scripts/candidate-catalog/product-audit.ts`. Keep `category-imbalance` in `rejectionCodes` because ingestion still owns that rejection code.

- [ ] **Step 4: Add an exact five-category cap test to ingestion**

First add `material: "Wood"` to the `product` object returned by the existing `record` helper in `tests/candidate-ingestion.test.ts`; this makes the helper satisfy the deterministic explicit-specification gate.

Add to `tests/candidate-ingestion.test.ts`:

```ts
it("counts only accepted records toward explicit category targets", async () => {
  const categories = [
    "dice-accessories",
    "card-game-tools",
    "game-night-accessories",
    "miniature-gaming-accessories",
    "rpg-accessories",
  ] as const;
  const sources = categories.map((category) => ({
    id: category,
    domain: "shop.example.test",
    load: async () => [record(`${category}-1`, category), record(`${category}-2`, category)],
  }));
  const targets = Object.fromEntries(categories.map((category) => [category, 2]));
  const result = await ingestCandidates({
    outputDir: `.candidate-catalog/test-five-targets-${Date.now()}`,
    sources,
    categoryCaps: targets,
    minimumTargets: targets,
  });
  expect(result.minimumTargetsMet).toBe(true);
  for (const category of categories) {
    expect(result.records.filter((item) =>
      item.product.category === category && item.audit.reviewStatus === "accepted",
    )).toHaveLength(2);
  }
});
```

- [ ] **Step 5: Define and use the production candidate targets**

Replace the single-line `main` in `scripts/audit-candidate-products.ts` with:

```ts
import { ingestCandidates } from "./candidate-catalog/ingest";
import { approvedSources } from "./candidate-catalog/sources";

export const candidateTargets = {
  "dice-accessories": 25,
  "card-game-tools": 25,
  "game-night-accessories": 25,
  "miniature-gaming-accessories": 25,
  "rpg-accessories": 25,
} as const;

async function main() {
  const result = await ingestCandidates({
    sources: process.env.CANDIDATE_AUDIT_NETWORK === "1" ? approvedSources : [],
    categoryCaps: candidateTargets,
    minimumTargets: candidateTargets,
  });
  console.log(result.report);
  if (!result.minimumTargetsMet) process.exitCode = 2;
}

void main();
```

- [ ] **Step 6: Run focused tests**

Run:

```powershell
npm test -- tests/candidate-product-audit.test.ts tests/candidate-ingestion.test.ts
```

Expected: both files pass; ingestion remains the only owner of category caps.

- [ ] **Step 7: Stop for a Git checkpoint**

Show the user the exact Task 1 diff. Do not stage or commit it without explicit approval.

### Task 2: Parse Shopify And HTML Collection Pages

**Files:**

- Create: `scripts/candidate-catalog/collection-parser.ts`
- Modify: `scripts/candidate-catalog/shopify-parser.ts`
- Test: `tests/candidate-collection-parser.test.ts`
- Test: `tests/candidate-shopify-parser.test.ts`

- [ ] **Step 1: Write collection parser tests**

Create `tests/candidate-collection-parser.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  discoverHtmlProductUrls,
  parseShopifyCollection,
} from "../scripts/candidate-catalog/collection-parser";

const context = {
  url: "https://shop.test/collections/trays/products.json?limit=250",
  merchant: "Shop",
  currency: "USD",
  capturedAt: "2026-07-14T00:00:00.000Z",
  category: "dice-accessories",
};

describe("candidate collection parsers", () => {
  it("converts every Shopify collection product with its canonical product URL", () => {
    const payload = {
      products: [{
        id: 1,
        handle: "walnut-tray",
        title: "Walnut Tray",
        body_html: "<p>Material: Solid walnut</p><p>Dimensions: 12 x 12 inches</p>",
        options: [{ name: "Title", values: ["Default Title"] }],
        variants: [{ id: 11, sku: "WT-1", price: "24.99", available: true }],
        images: [{ src: "https://cdn.shop.test/walnut.jpg", width: 1600, height: 1600 }],
      }],
    };
    const [record] = parseShopifyCollection(payload, context);
    expect(record.product.sourceUrl).toBe("https://shop.test/products/walnut-tray");
    expect(record.variants[0].sku).toBe("WT-1");
  });

  it("discovers unique same-origin HTML product links in document order", () => {
    const html = `<a class="card-title" href="/first/">First</a>
      <a class="card-title" href="https://shop.test/second/">Second</a>
      <a class="card-title" href="/first/">Duplicate</a>
      <a class="card-title" href="https://other.test/nope/">Other</a>`;
    expect(discoverHtmlProductUrls(html, "https://shop.test/list/", ".card-title"))
      .toEqual(["https://shop.test/first/", "https://shop.test/second/"]);
  });

  it("rejects a Shopify collection without handles and an empty HTML selector", () => {
    expect(() => parseShopifyCollection({ products: [{ id: 1 }] }, context)).toThrow();
    expect(() => discoverHtmlProductUrls("<p>none</p>", context.url, ".card-title"))
      .toThrow(/no product links/i);
  });
});
```

- [ ] **Step 2: Run the new test and verify it fails**

Run:

```powershell
npm test -- tests/candidate-collection-parser.test.ts
```

Expected: FAIL because `collection-parser.ts` does not exist.

- [ ] **Step 3: Extract only explicitly labeled Shopify specifications**

Add a focused test to `tests/candidate-shopify-parser.test.ts` using `body_html` with labeled `Material:`, `Dimensions:`, `Weight:`, `Package contents:`, and `Compatibility:` paragraphs. Assert that the resulting product contains only those observed fields.

In `scripts/candidate-catalog/shopify-parser.ts`, replace the description-only helper with a helper that preserves paragraph/list boundaries and extracts only labels:

```ts
function descriptionAndSpecs(html?: string) {
  if (!html) return { description: undefined, specs: {} };
  const $ = load(html);
  const lines = $("p,li").toArray()
    .map((node) => $(node).text().replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const description = $.root().text().replace(/\s+/g, " ").trim() || undefined;
  const specs: Record<string, string> = {};
  for (const line of lines) {
    const match = line.match(/^(material|materials|dimensions?|size|weight|package contents?|includes?|compatibility)\s*:\s*(.+)$/i);
    if (match) specs[match[1].toLowerCase()] = match[2].trim();
  }
  return { description, specs };
}
```

Map `material`, `dimensions`/`size`, `weight`, `package contents`/`includes`, and `compatibility` into the existing candidate product fields. Do not extract unlabeled marketing claims and do not synthesize a specification when no label exists.

- [ ] **Step 4: Implement the collection parser**

Create `scripts/candidate-catalog/collection-parser.ts`:

```ts
import { load } from "cheerio";
import { z } from "zod";
import type { CandidateRecord } from "../../src/types/candidate-catalog";
import { parseShopifyCandidate } from "./shopify-parser";

const collectionSchema = z.object({
  products: z.array(z.object({ handle: z.string().trim().min(1) }).passthrough()),
}).strict();

type SourceContext = {
  url: string;
  merchant: string;
  currency: string;
  capturedAt: string;
  category: string;
};

export function parseShopifyCollection(
  payload: unknown,
  source: SourceContext,
): CandidateRecord[] {
  const collection = collectionSchema.parse(payload);
  const origin = new URL(source.url).origin;
  return collection.products.map((product) => parseShopifyCandidate(product, {
    ...source,
    url: new URL(`/products/${product.handle}`, origin).toString(),
  }));
}

export function discoverHtmlProductUrls(
  html: string,
  listingUrl: string,
  selector: string,
): string[] {
  const $ = load(html);
  const origin = new URL(listingUrl).origin;
  const urls = $(selector).toArray().flatMap((node) => {
    const href = $(node).is("a") ? $(node).attr("href") : $(node).find("a").first().attr("href");
    if (!href) return [];
    const url = new URL(href, listingUrl);
    return url.origin === origin ? [url.toString()] : [];
  });
  const unique = [...new Set(urls)];
  if (unique.length === 0) throw new Error("Collection contains no product links");
  return unique;
}
```

- [ ] **Step 5: Run collection parser tests**

Run:

```powershell
npm test -- tests/candidate-collection-parser.test.ts tests/candidate-shopify-parser.test.ts tests/candidate-html-parser.test.ts
```

Expected: all three parser test files pass.

- [ ] **Step 6: Stop for a Git checkpoint**

Show the exact Task 2 files. Do not stage or commit them without explicit approval.

### Task 3: Teach Ingestion To Crawl Collections Safely

**Files:**

- Modify: `scripts/candidate-catalog/sources.ts`
- Modify: `scripts/candidate-catalog/ingest.ts`
- Test: `tests/candidate-ingestion.test.ts`

- [ ] **Step 1: Add failing collection-ingestion tests**

Add tests that inject `accessCheck` and `fetcher` and assert:

```ts
it("fetches Shopify collection products through the injected cache", async () => {
  const payload = { products: [{
    id: "p1", handle: "tray", title: "Tray",
    body_html: "<p>Material: Wood</p><p>Dimensions: 12 x 12 inches</p>",
    options: [{ name: "Title", values: ["Default Title"] }],
    variants: [{ id: 1, sku: "P1", price: "10", available: true }],
    images: ["https://img.test/p.png"],
  }] };
  const result = await ingestCandidates({
    outputDir: `.candidate-catalog/test-shopify-collection-${Date.now()}`,
    sources: [{
      id: "shop-collection", domain: "shop.test",
      url: "https://shop.test/collections/trays/products.json?limit=250",
      parser: "shopify-collection",
      context: { merchant: "Shop", currency: "USD", category: "dice-accessories" },
    }],
    accessCheck: async () => ({ allowed: true, reason: "allowed-by-robots", robotsUrl: "https://shop.test/robots.txt" }),
    fetcher: async (url) => ({ url, status: 200, headers: {}, body: JSON.stringify(payload), fetchedAt: "2026-07-14T00:00:00.000Z", cacheKey: "x", fromCache: false }),
  });
  expect(result.records[0].product.sourceUrl).toBe("https://shop.test/products/tray");
});
```

Also add an HTML collection test with a listing response containing `.card-title` links and two product responses. Assert that access is checked for the listing and for each discovered product URL before product fetches run.

- [ ] **Step 2: Run the ingestion tests and verify failure**

Run:

```powershell
npm test -- tests/candidate-ingestion.test.ts
```

Expected: FAIL because the source parser union does not accept collection parsers.

- [ ] **Step 3: Extend the source type**

Change `CandidateSource` in `scripts/candidate-catalog/sources.ts` to:

```ts
export type CandidateSource = {
  id: string;
  domain: string;
  url?: string;
  parser?: "shopify" | "html" | "shopify-collection" | "html-collection";
  productLinkSelector?: string;
  context?: {
    merchant: string;
    currency: string;
    category: CandidateRecord["product"]["category"];
  };
  load?: () => Promise<Iterable<CandidateRecord> | CandidateRecord[]>;
};
```

- [ ] **Step 4: Add one access-checked fetch helper and collection branches**

In `scripts/candidate-catalog/ingest.ts`, add imports for the collection parsers and a helper with this contract:

```ts
async function checkedFetch(
  url: string,
  config: IngestionConfig,
  cacheDir: string,
) {
  const access = await (config.accessCheck ?? checkSourceAccess)(url);
  if (!access.allowed) throw new Error("source-access-denied");
  return (config.fetcher ?? fetchCached)(url, { cacheDir });
}
```

Build the capture context from the actual fetch timestamp:

```ts
const sourceContext = {
  ...source.context,
  url: source.url,
  capturedAt: response.fetchedAt,
};
```

Use these exact branches:

```ts
if (source.parser === "shopify-collection") {
  loaded = parseShopifyCollection(JSON.parse(response.body), sourceContext);
} else if (source.parser === "html-collection") {
  if (!source.productLinkSelector) throw new Error("source-adapter-incomplete");
  const urls = discoverHtmlProductUrls(response.body, source.url, source.productLinkSelector);
  const records: CandidateRecord[] = [];
  for (const url of urls) {
    const productResponse = await checkedFetch(url, config, path.join(outputDir, "cache"));
    records.push(parseHtmlCandidate(productResponse.body, {
      ...source.context,
      url,
      capturedAt: productResponse.fetchedAt,
    }));
  }
  loaded = records;
}
```

The existing single-product `shopify` and `html` branches must also use `checkedFetch` and the real `fetchedAt`; do not keep the epoch timestamps currently embedded in `sources.ts`.

- [ ] **Step 5: Run access, fetch, parser, and ingestion tests**

Run:

```powershell
npm test -- tests/candidate-access.test.ts tests/candidate-ingestion.test.ts tests/candidate-collection-parser.test.ts
```

Expected: all tests pass, with no fetch after an access denial.

- [ ] **Step 6: Stop for a Git checkpoint**

Show the exact Task 3 diff. Do not stage or commit it without explicit approval.

### Task 4: Audit And Persist Only Accepted Private Images

**Files:**

- Create: `scripts/candidate-catalog/image-pipeline.ts`
- Modify: `scripts/candidate-catalog/ingest.ts`
- Modify: `scripts/audit-candidate-products.ts`
- Test: `tests/candidate-image-pipeline.test.ts`
- Test: `tests/candidate-ingestion.test.ts`

- [ ] **Step 1: Write the image pipeline tests**

Create `tests/candidate-image-pipeline.test.ts` with a valid candidate fixture and these assertions:

```ts
it("keeps accepted private images and records their audit metadata", async () => {
  const result = await auditCandidateImages(record(), {
    destination: ".candidate-catalog/images/p1",
    auditImage: async () => ({
      status: "accepted", reasons: [], sha256: "abc",
      localPath: ".candidate-catalog/images/p1/image.webp",
      dimensions: { width: 1600, height: 1600 }, format: "webp",
    }),
  });
  expect(result.images[0]).toMatchObject({
    localPath: ".candidate-catalog/images/p1/image.webp",
    audit: { status: "accepted", results: [] },
  });
});

it("rejects a candidate when no image passes", async () => {
  const result = await auditCandidateImages(record(), {
    destination: ".candidate-catalog/images/p1",
    auditImage: async () => ({ status: "flagged", reasons: ["insufficient-resolution"] }),
  });
  expect(result.audit.reviewStatus).toBe("rejected");
  expect(result.audit.rejectionReasons).toContain("no-accepted-images");
});
```

- [ ] **Step 2: Run the test and verify failure**

Run:

```powershell
npm test -- tests/candidate-image-pipeline.test.ts
```

Expected: FAIL because `image-pipeline.ts` does not exist.

- [ ] **Step 3: Implement the image pipeline**

Create `scripts/candidate-catalog/image-pipeline.ts` with:

```ts
import type { CandidateRecord } from "../../src/types/candidate-catalog";
import type { ImageAuditResult } from "./image-audit";

export type ImageAuditor = (
  image: CandidateRecord["images"][number],
  destination: string,
) => Promise<ImageAuditResult>;

export async function auditCandidateImages(
  candidate: CandidateRecord,
  options: { destination: string; auditImage: ImageAuditor },
): Promise<CandidateRecord> {
  const images = [];
  for (const image of candidate.images) {
    const result = await options.auditImage(image, options.destination);
    if (result.status !== "accepted" || !result.localPath || !result.dimensions) continue;
    images.push({
      ...image,
      localPath: result.localPath,
      dimensions: result.dimensions,
      audit: { status: "accepted" as const, results: result.reasons },
    });
  }
  if (images.length > 0) return { ...candidate, images };
  return {
    ...candidate,
    images: candidate.images,
    audit: {
      ...candidate.audit,
      reviewStatus: "rejected",
      rejectionReasons: [...new Set([...candidate.audit.rejectionReasons, "no-accepted-images"])],
    },
  };
}
```

Add `no-accepted-images` to `rejectionCodes`.

- [ ] **Step 4: Inject image auditing into ingestion**

Extend `IngestionConfig`:

```ts
imageAuditor?: ImageAuditor;
```

After deterministic product audit and before adding the record to `byId`, run the image stage only when the product audit is accepted:

```ts
const withImages = config.imageAuditor && audit.reviewStatus === "accepted"
  ? await auditCandidateImages({ ...parsed, audit }, {
      destination: path.join(outputDir, "images", safeId, parsed.product.sourceProductId),
      auditImage: config.imageAuditor,
    })
  : { ...parsed, audit };
```

Store `withImages`, not the pre-image record.

- [ ] **Step 5: Enable the real image auditor only for the network command**

In `scripts/audit-candidate-products.ts`, import `downloadAndAuditImage` and add:

```ts
imageAuditor: process.env.CANDIDATE_AUDIT_NETWORK === "1"
  ? downloadAndAuditImage
  : undefined,
```

- [ ] **Step 6: Run image and ingestion tests**

Run:

```powershell
npm test -- tests/candidate-image-audit.test.ts tests/candidate-image-pipeline.test.ts tests/candidate-ingestion.test.ts
```

Expected: all tests pass; production/public destinations remain rejected.

- [ ] **Step 7: Stop for a Git checkpoint**

Show the exact Task 4 diff. Do not stage or commit it without explicit approval.

### Task 5: Configure The Audited Public Source Shortlist

**Files:**

- Modify: `scripts/candidate-catalog/sources.ts`
- Test: `tests/candidate-ingestion.test.ts`

- [ ] **Step 1: Add a source-manifest structural test**

Import `approvedSources` from `scripts/candidate-catalog/sources.ts`, then add a test that verifies unique IDs, HTTPS URLs, matching domains, explicit categories, and collection-specific configuration:

```ts
it("defines unique, explicit, HTTPS candidate collection sources", () => {
  expect(new Set(approvedSources.map(({ id }) => id)).size).toBe(approvedSources.length);
  for (const source of approvedSources) {
    expect(source.url).toMatch(/^https:\/\//);
    expect(new URL(source.url!).hostname).toMatch(new RegExp(`${source.domain.replaceAll(".", "\\.")}$`));
    expect(source.context?.category).toBeTruthy();
    if (source.parser === "html-collection") expect(source.productLinkSelector).toBeTruthy();
  }
});
```

- [ ] **Step 2: Replace epoch/single-page source entries with the exact collection shortlist**

Configure these source groups in `scripts/candidate-catalog/sources.ts`:

```ts
export const approvedSources: CandidateSource[] = [
  { id: "role4-dice-accessories", domain: "role4initiative.com", url: "https://role4initiative.com/collections/dice-accessories/products.json?limit=250", parser: "shopify-collection", context: { merchant: "Role 4 Initiative", currency: "USD", category: "dice-accessories" } },
  { id: "diehard-dice-trays", domain: "dieharddice.com", url: "https://www.dieharddice.com/collections/dice-trays/products.json?limit=250", parser: "shopify-collection", context: { merchant: "Die Hard Dice", currency: "USD", category: "dice-accessories" } },
  { id: "dragon-shield-boxes", domain: "dragonshield.com", url: "https://www.dragonshield.com/collections/boxes/products.json?limit=250", parser: "shopify-collection", context: { merchant: "Dragon Shield", currency: "USD", category: "card-game-tools" } },
  { id: "vaultx-deck-boxes", domain: "us.vaultx.com", url: "https://us.vaultx.com/collections/deck-boxes/products.json?limit=250", parser: "shopify-collection", context: { merchant: "Vault X", currency: "USD", category: "card-game-tools" } },
  { id: "forged-card-storage", domain: "forgedgaming.com", url: "https://forgedgaming.com/collections/card-storage-organization/products.json?limit=250", parser: "shopify-collection", context: { merchant: "Forged Gaming", currency: "USD", category: "card-game-tools" } },
  { id: "role4-screens-towers", domain: "role4initiative.com", url: "https://role4initiative.com/collections/screens-and-towers/products.json?limit=250", parser: "shopify-collection", context: { merchant: "Role 4 Initiative", currency: "USD", category: "game-night-accessories" } },
  { id: "forged-dice-towers", domain: "forgedgaming.com", url: "https://forgedgaming.com/collections/dice-towers/products.json?limit=250", parser: "shopify-collection", context: { merchant: "Forged Gaming", currency: "USD", category: "game-night-accessories" } },
  { id: "role4-games", domain: "role4initiative.com", url: "https://role4initiative.com/collections/types/products.json?q=games&limit=250", parser: "shopify-collection", context: { merchant: "Role 4 Initiative", currency: "USD", category: "game-night-accessories" } },
  { id: "forged-player-gm", domain: "forgedgaming.com", url: "https://forgedgaming.com/collections/player-gm-accessories/products.json?limit=250", parser: "shopify-collection", context: { merchant: "Forged Gaming", currency: "USD", category: "rpg-accessories" } },
  { id: "role4-dungeon-tiles", domain: "role4initiative.com", url: "https://role4initiative.com/collections/dungeon-tiles/products.json?limit=250", parser: "shopify-collection", context: { merchant: "Role 4 Initiative", currency: "USD", category: "rpg-accessories" } },
  { id: "battlefoam-custom-trays", domain: "us.battlefoam.com", url: "https://us.battlefoam.com/custom-foam-trays/", parser: "html-collection", productLinkSelector: ".card-title", context: { merchant: "Battle Foam", currency: "USD", category: "miniature-gaming-accessories" } },
  { id: "battlefoam-tray-kits", domain: "us.battlefoam.com", url: "https://us.battlefoam.com/foam-tray-kits/", parser: "html-collection", productLinkSelector: ".card-title", context: { merchant: "Battle Foam", currency: "USD", category: "miniature-gaming-accessories" } },
  { id: "battlefoam-troop-trays", domain: "us.battlefoam.com", url: "https://us.battlefoam.com/troop-foam-trays-2/", parser: "html-collection", productLinkSelector: ".card-title", context: { merchant: "Battle Foam", currency: "USD", category: "miniature-gaming-accessories" } },
];
```

Before implementation accepts this list, make one read-only access check per exact URL. Remove any source that fails closed; do not replace it with an unreviewed domain during the same task.

- [ ] **Step 3: Run the manifest and ingestion tests**

Run:

```powershell
npm test -- tests/candidate-ingestion.test.ts
```

Expected: source manifest tests and ingestion tests pass without network access.

- [ ] **Step 4: Stop for a source checkpoint**

Report sources removed by access checks and predicted category coverage. Do not run the full crawl until the user confirms the surviving source list.

### Task 6: Serve Accepted Candidate Images Only In Local Development

**Files:**

- Create: `src/lib/server/private-candidate-assets.ts`
- Create: `src/app/preview-assets/[...path]/route.ts`
- Modify: `src/lib/server/private-candidate-preview.ts`
- Test: `tests/candidate-preview-assets.test.ts`
- Test: `tests/candidate-preview.test.ts`

- [ ] **Step 1: Write resolver and loader tests**

Create `tests/candidate-preview-assets.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { resolvePrivateCandidateAsset } from "../src/lib/server/private-candidate-assets";

describe("private candidate preview assets", () => {
  it("resolves an asset below the ignored private image root in development", () => {
    expect(resolvePrivateCandidateAsset(["source", "image.webp"], {
      nodeEnv: "development", previewEnabled: true,
    }).replaceAll("\\", "/")).toMatch(/\.candidate-catalog\/images\/source\/image\.webp$/);
  });

  it("rejects production, a disabled preview, traversal, and empty paths", () => {
    expect(() => resolvePrivateCandidateAsset(["image.webp"], { nodeEnv: "production", previewEnabled: true })).toThrow(/disabled/i);
    expect(() => resolvePrivateCandidateAsset(["image.webp"], { nodeEnv: "development", previewEnabled: false })).toThrow(/disabled/i);
    expect(() => resolvePrivateCandidateAsset(["..", "records.json"], { nodeEnv: "development", previewEnabled: true })).toThrow(/path/i);
    expect(() => resolvePrivateCandidateAsset([], { nodeEnv: "development", previewEnabled: true })).toThrow(/path/i);
  });
});
```

Extend `tests/candidate-preview.test.ts` so a mixed accepted/flagged file returns accepted records only and rejects files with no accepted records. Complete the existing fixture before schema parsing with `purchasableCombinations: [{}]` plus matching `provenance` entries for every fact used by the preview record.

- [ ] **Step 2: Run tests and verify failure**

Run:

```powershell
npm test -- tests/candidate-preview-assets.test.ts tests/candidate-preview.test.ts
```

Expected: FAIL because the resolver and route do not exist and the loader currently maps every record.

- [ ] **Step 3: Implement the server-only resolver**

Create `src/lib/server/private-candidate-assets.ts`:

```ts
import { resolve, sep } from "node:path";

export function resolvePrivateCandidateAsset(
  segments: string[],
  runtime: { nodeEnv?: string; previewEnabled: boolean },
) {
  if (runtime.nodeEnv === "production" || !runtime.previewEnabled) {
    throw new Error("Private candidate assets are disabled");
  }
  if (segments.length === 0 || segments.some((segment) => !segment || segment === "." || segment === ".." || segment.includes("/") || segment.includes("\\"))) {
    throw new Error("Invalid private candidate asset path");
  }
  const root = resolve(".candidate-catalog", "images");
  const target = resolve(root, ...segments);
  if (!target.startsWith(`${root}${sep}`)) throw new Error("Invalid private candidate asset path");
  return target;
}
```

- [ ] **Step 4: Implement the development-only route**

Create `src/app/preview-assets/[...path]/route.ts`:

```ts
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { NextResponse } from "next/server";
import { resolvePrivateCandidateAsset } from "@/lib/server/private-candidate-assets";

const contentTypes: Record<string, string> = {
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".webp": "image/webp", ".avif": "image/avif",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  try {
    const { path } = await context.params;
    const file = resolvePrivateCandidateAsset(path, {
      nodeEnv: process.env.NODE_ENV,
      previewEnabled: process.env.PRIVATE_CANDIDATE_PREVIEW === "1",
    });
    const contentType = contentTypes[extname(file).toLowerCase()];
    if (!contentType) return new NextResponse(null, { status: 404 });
    return new NextResponse(await readFile(file), {
      headers: { "content-type": contentType, "cache-control": "private, no-store" },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
```

- [ ] **Step 5: Filter and validate accepted preview records**

In `src/lib/server/private-candidate-preview.ts`, import `candidateRecordSchema` from `../../../scripts/candidate-catalog/schema`, parse every record with it, filter `reviewStatus === "accepted"`, reject when none remain, then map with `previewProduct`. Preserve the existing private-root containment check.

```ts
const candidates = records
  .map((record) => candidateRecordSchema.parse(record))
  .filter((record) => record.audit.reviewStatus === "accepted");
if (candidates.length === 0) throw new Error("Private candidate records contain no accepted audit records");
const products = candidates.map(previewProduct);
```

- [ ] **Step 6: Run preview tests**

Run:

```powershell
npm test -- tests/candidate-preview-assets.test.ts tests/candidate-preview.test.ts tests/candidate-products.test.ts
```

Expected: all preview and presentation tests pass.

- [ ] **Step 7: Stop for a Git checkpoint**

Show the exact Task 6 diff. Do not stage or commit it without explicit approval.

### Task 7: Extend Production Safeguard Verification

**Files:**

- Modify: `scripts/check-production-safeguards.ts`
- Test: `tests/candidate-preview-assets.test.ts`

- [ ] **Step 1: Add a production-order assertion**

In `scripts/check-production-safeguards.ts`, import `resolvePrivateCandidateAsset` and assert both catalog and asset safeguards fail before receiving a usable path:

```ts
try {
  resolvePrivateCandidateAsset(["must-not-be-read.webp"], {
    nodeEnv: "production",
    previewEnabled: true,
  });
  throw new Error("Production unexpectedly accepted a private candidate asset.");
} catch (error) {
  if (!(error instanceof Error) || !/disabled/i.test(error.message)) throw error;
}
```

- [ ] **Step 2: Run safeguard tests and script**

Run:

```powershell
npm test -- tests/candidate-preview-assets.test.ts tests/candidate-preview.test.ts
npm run check:production-safeguards
```

Expected: tests pass and the script prints `Production candidate-preview safeguards passed.`

- [ ] **Step 3: Run consumer-output tests**

Run:

```powershell
npm test -- tests/consumer-output.test.ts tests/consumer-catalog.test.ts tests/storefront-truthfulness.test.tsx
```

Expected: public output remains free of candidate records, paths, source terms, and rights metadata.

- [ ] **Step 4: Stop for a Git checkpoint**

Show the exact Task 7 diff. Do not stage or commit it without explicit approval.

### Task 8: Verify The Implementation Before Network Use

**Files:**

- No additional source files.
- Generated build output remains untracked/ignored as already configured.

- [ ] **Step 1: Run all candidate tests**

Run:

```powershell
npm test -- tests/candidate-*.test.ts tests/candidate-preview-assets.test.ts
```

Expected: every candidate test file passes.

- [ ] **Step 2: Run static checks**

Run:

```powershell
npm run lint
npm run typecheck
git diff --check
```

Expected: all commands exit zero; `git diff --check` may show only the existing line-ending notices.

- [ ] **Step 3: Run unified verification**

Run:

```powershell
npm run verify
```

Expected: tests, lint, TypeScript, catalog integrity, production build, consumer-output scan, internal-link scan, and production safeguards pass. The command may regenerate `.next/` and `out/` but must not change public source files.

- [ ] **Step 4: Recheck exact worktree scope**

Run:

```powershell
git status --short --untracked-files=all
git diff --stat
```

Expected: only the pre-existing dirty worktree plus files in this plan's locked scope appear. Stop if any unrelated file changed.

### Task 9: Run The Private Crawl And Review Its Audit

**Files:**

- Private output only under `.candidate-catalog/`.

- [ ] **Step 1: Obtain user approval for network execution**

Show the surviving exact source URLs from Task 5, the 1.5-second per-host minimum interval, the approximate request count, and the private output directories. Do not start the crawl until the user approves that network scope.

- [ ] **Step 2: Run the candidate crawl**

Run in PowerShell:

```powershell
$env:CANDIDATE_AUDIT_NETWORK = "1"
npm run candidates:audit
Remove-Item Env:CANDIDATE_AUDIT_NETWORK
```

Expected: the command writes only ignored `.candidate-catalog/` artifacts. Exit code 0 means all five 25-record targets are met; exit code 2 means the sanitized audit identifies category shortfalls.

- [ ] **Step 3: Inspect private results without exposing records publicly**

Run:

```powershell
Get-Content -Raw -LiteralPath '.candidate-catalog/audit.md'
git status --short --ignored -- .candidate-catalog
```

Expected: the audit lists accepted/flagged/rejected counts, source domains, rejection codes, and exact category shortfalls without product-level provenance in public output; Git reports all runtime files ignored.

- [ ] **Step 4: Stop if a category target is unmet**

Do not invent records, duplicate products, relax SKU/specification/image gates, or reclassify unrelated products. Report the exact accepted count for each category and propose a separate source-admission follow-up.

### Task 10: Start And Inspect The Local Private Preview

**Files:**

- No source-file changes.

- [ ] **Step 1: Start a separate local preview only after confirming port ownership**

Do not replace or stop the existing port 3047 process without user direction. Use a new port:

```powershell
$env:PRIVATE_CANDIDATE_PREVIEW = "1"
npm run dev -- -p 3048
```

Expected: Next starts on `http://localhost:3048/` in development. Keep the shell session ID so it can be stopped precisely.

- [ ] **Step 2: Inspect homepage, shop, and a candidate product**

Confirm:

- only accepted candidates render;
- candidate images return 200 only through `/preview-assets/...` on port 3048;
- product cards preserve equal image stages, desktop two-line titles, mobile three-line titles, aligned information regions, and bottom-aligned controls;
- public-facing copy in the local preview remains English;
- checkout and conventional payment remain unavailable;
- no candidate, source, provenance, or rights wording is shown in the rendered consumer UI.

- [ ] **Step 3: Recheck production rejection**

Run:

```powershell
$env:NODE_ENV = "production"
$env:PRIVATE_CANDIDATE_PREVIEW = "1"
npm run check:production-safeguards
Remove-Item Env:PRIVATE_CANDIDATE_PREVIEW
Remove-Item Env:NODE_ENV
```

Expected: the safeguard script passes because production rejects both candidate records and candidate asset paths.

- [ ] **Step 4: Report final results and exact proposed staging groups**

Report accepted counts by category, rejected/flagged totals, source failures, local preview URL, verification results, and every changed implementation file. Propose logical staging groups, but do not stage or commit until the user explicitly approves the exact files.
