# Structured Source Admission Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a private, evidence-first source-admission gate and a run-isolated candidate crawl that targets 25 accepted products in each existing storefront category without changing public catalog data or public images.

**Architecture:** A shared source loader fetches a listing and parses products with per-product failure isolation. A pure admission evaluator audits at most five products without downloading images, writes a private decision report, and returns only admitted source IDs. The full crawler consumes that report, writes records under `.candidate-catalog/runs/<run-id>/`, writes images under `.candidate-catalog/images/<run-id>/`, and stops image work when an accepted-only category quota reaches 25.

**Tech Stack:** TypeScript, Node.js filesystem APIs, Cheerio, Zod, Vitest, existing candidate audit/image pipeline, Next.js private preview safeguards.

---

## Exact implementation file map

Create:

- `scripts/candidate-catalog/structured-evidence.ts` — normalize only explicitly labeled structured specifications.
- `scripts/candidate-catalog/source-loader.ts` — access-check, fetch, discover, parse, and isolate product failures.
- `scripts/candidate-catalog/source-admission.ts` — evaluate the five-product threshold and render private reports.
- `scripts/admit-candidate-sources.ts` — run-ID-scoped admission CLI.
- `tests/candidate-structured-evidence.test.ts` — structured evidence acceptance/rejection tests.
- `tests/candidate-source-loader.test.ts` — collection limits and per-product isolation tests.
- `tests/candidate-source-admission.test.ts` — threshold, report, and no-image tests.

Modify:

- `package.json` — add the private admission command.
- `scripts/candidate-catalog/sources.ts` — add exact proposed source entries while keeping admission status separate.
- `scripts/candidate-catalog/html-parser.ts` — consume JSON-LD properties, tables, definition lists, and labeled fields only.
- `scripts/candidate-catalog/shopify-parser.ts` — stop treating free-form paragraphs as specifications; accept labeled list fields and Size/Material options.
- `scripts/candidate-catalog/product-audit.ts` — reject ambiguous availability and preorder-only products.
- `scripts/candidate-catalog/ingest.ts` — reuse the loader, count accepted records only, isolate images by run ID, and skip images after quota.
- `scripts/audit-candidate-products.ts` — require a selected run and an admission result before crawling.
- `tests/candidate-html-parser.test.ts` — cover every approved HTML evidence channel and description omission.
- `tests/candidate-shopify-parser.test.ts` — cover structured Shopify fields and Color-only rejection.
- `tests/candidate-product-audit.test.ts` — cover ambiguous availability and preorder rejection.
- `tests/candidate-ingestion.test.ts` — cover accepted-only quota and run-specific image destinations.

Explicitly out of scope:

- `src/data/public-products.json`
- `public/images/products/`
- all storefront components and styles
- checkout, payment, merchant, shipping, returns, and policy configuration
- staging or committing without a fresh exact-scope approval

### Task 1: Structured specification extraction

**Files:**

- Create: `scripts/candidate-catalog/structured-evidence.ts`
- Create: `tests/candidate-structured-evidence.test.ts`
- Modify: `scripts/candidate-catalog/html-parser.ts`
- Modify: `scripts/candidate-catalog/shopify-parser.ts`
- Modify: `tests/candidate-html-parser.test.ts`
- Modify: `tests/candidate-shopify-parser.test.ts`

- [ ] **Step 1: Write failing extractor tests**

```ts
import { describe, expect, it } from "vitest";
import { collectStructuredEvidence, evidenceToProductFields } from "../scripts/candidate-catalog/structured-evidence";

describe("structured candidate evidence", () => {
  it("accepts approved labels and ignores Color as a specification", () => {
    const evidence = collectStructuredEvidence([
      ["Material", "Polypropylene"],
      ["Capacity", "100 double-sleeved cards"],
      ["Color", "Black"],
    ]);
    expect(evidenceToProductFields(evidence)).toMatchObject({
      material: "Polypropylene",
      compatibility: ["Capacity: 100 double-sleeved cards"],
    });
    expect(evidenceToProductFields(collectStructuredEvidence([["Color", "Black"]])))
      .toEqual({});
  });

  it("rejects prose and unapproved labels", () => {
    expect(collectStructuredEvidence([
      ["Description", "Premium and durable"],
      ["Why buy it", "Ideal for every player"],
    ])).toEqual([]);
  });
});
```

- [ ] **Step 2: Run the focused test and confirm the missing-module failure**

Run: `npx vitest run tests/candidate-structured-evidence.test.ts`

Expected: FAIL because `structured-evidence.ts` does not exist.

- [ ] **Step 3: Implement the shared label allowlist and field mapping**

```ts
export type StructuredEvidence = { label: string; value: string };

const labels = new Map([
  ["material", "material"], ["materials", "material"],
  ["dimensions", "dimensions"], ["dimension", "dimensions"], ["size", "dimensions"],
  ["weight", "weight"],
  ["package contents", "packageContents"], ["includes", "packageContents"],
  ["compatibility", "compatibility"], ["capacity", "compatibility"],
] as const);

const clean = (value: string) => value.replace(/\s+/g, " ").trim();

export function collectStructuredEvidence(entries: Iterable<readonly [string, string]>): StructuredEvidence[] {
  return [...entries].flatMap(([rawLabel, rawValue]) => {
    const label = clean(rawLabel).replace(/:$/, "").toLowerCase();
    const value = clean(rawValue);
    return labels.has(label) && value ? [{ label, value }] : [];
  });
}

export function evidenceToProductFields(evidence: StructuredEvidence[]) {
  const result: Record<string, unknown> = {};
  for (const item of evidence) {
    const target = labels.get(item.label)!;
    if (target === "dimensions") result.dimensions = { value: item.value };
    else if (target === "compatibility") {
      const values = (result.compatibility ??= []) as string[];
      values.push(`${item.label === "capacity" ? "Capacity: " : ""}${item.value}`);
    } else result[target] = item.value;
  }
  return result;
}
```

Update `parseHtmlCandidate()` to assemble entry pairs from JSON-LD `additionalProperty`, specification tables, `dt`/`dd` pairs, and `[data-product-field]` labels/values. Update `parseShopifyCandidate()` to assemble pairs from labeled `li`, table, and definition-list markup plus explicit `Size` and `Material` product options. Neither parser may scan free-form paragraph text for specifications.

- [ ] **Step 4: Add parser fixtures for all evidence channels**

Add tests that assert:

```ts
expect(parsed.product).toMatchObject({
  material: "Polypropylene",
  dimensions: { value: "74 x 57 x 96 mm" },
  packageContents: "Card divider",
  compatibility: expect.arrayContaining(["Capacity: 80 double-sleeved cards"]),
});
```

Also assert that prose-only `"Material: premium-feel construction"` in a `<p>` and a Color-only Shopify option leave all required specification fields absent.

- [ ] **Step 5: Run parser tests**

Run: `npx vitest run tests/candidate-structured-evidence.test.ts tests/candidate-html-parser.test.ts tests/candidate-shopify-parser.test.ts`

Expected: PASS.

- [ ] **Step 6: Git checkpoint**

Show the exact six files above and request explicit approval before any `git add` or commit. If approved, use commit message `feat: extract structured candidate evidence`.

### Task 2: Explicit availability and description safety

**Files:**

- Modify: `scripts/candidate-catalog/html-parser.ts`
- Modify: `scripts/candidate-catalog/shopify-parser.ts`
- Modify: `scripts/candidate-catalog/product-audit.ts`
- Modify: `tests/candidate-html-parser.test.ts`
- Modify: `tests/candidate-shopify-parser.test.ts`
- Modify: `tests/candidate-product-audit.test.ts`

- [ ] **Step 1: Write failing audit tests**

```ts
it("rejects ambiguous availability and preorder-only products", () => {
  const ambiguous = base();
  ambiguous.product.availabilityText = undefined;
  ambiguous.variants[0].stock = undefined;
  expect(reasons(ambiguous)).toContain("ambiguous-availability");
  expect(reasons(base({ availabilityText: "Pre-order" }))).toContain("preorder-only");
});
```

Add parser tests requiring a directly observed JSON-LD/variant availability value and a directly observed `priceCurrency` on every HTML offer. An absent or mismatched currency must throw rather than falling back to the configured expected currency. Add description tests proving that a description containing shipping, returns, subscription, source, or policy wording is omitted as a whole while a neutral product-only description is retained.

- [ ] **Step 2: Run tests and confirm failures**

Run: `npx vitest run tests/candidate-product-audit.test.ts tests/candidate-html-parser.test.ts tests/candidate-shopify-parser.test.ts`

Expected: FAIL because the two rejection codes and whole-description omission are not implemented.

- [ ] **Step 3: Implement deterministic rules**

Add `ambiguous-availability` and `preorder-only` to `rejectionCodes`. In `auditCandidate()` add:

```ts
if (!product.availabilityText && candidate.variants.every((variant) => variant.stock === undefined)) {
  reasons.push("ambiguous-availability");
}
if (/\bpre[- ]?order\b/i.test(product.availabilityText ?? "")) reasons.push("preorder-only");
```

In both parsers, retain an optional description only when it does not match:

```ts
const nonProductDescription = /\b(source|supplier|vendor|shipping|delivery policy|returns?|refund|subscription|subscribe|membership)\b/i;
const safeDescription = description && !nonProductDescription.test(description) ? description : undefined;
```

Do not selectively rewrite description words.

In `parseHtmlCandidate()`, validate before constructing each price:

```ts
const observedCurrency = text(offer?.priceCurrency);
if (!observedCurrency) throw new Error("Offer requires an observed currency");
if (observedCurrency !== source.currency) throw new Error("Offer currency does not match source currency");
```

For the existing HTML-meta fallback, populate `priceCurrency` only from `meta[property='product:price:currency']`; if that meta value is absent, the same observed-currency error applies.

- [ ] **Step 4: Run focused tests**

Run: `npx vitest run tests/candidate-product-audit.test.ts tests/candidate-html-parser.test.ts tests/candidate-shopify-parser.test.ts`

Expected: PASS.

- [ ] **Step 5: Git checkpoint**

Show the exact six files above and request approval before staging. If approved, use commit message `fix: require explicit candidate availability`.

### Task 3: Reusable source loader with product failure isolation

**Files:**

- Create: `scripts/candidate-catalog/source-loader.ts`
- Create: `tests/candidate-source-loader.test.ts`
- Modify: `scripts/candidate-catalog/ingest.ts`

- [ ] **Step 1: Write failing loader tests**

```ts
const source: CandidateSource = {
  id: "shop-trays",
  domain: "shop.test",
  url: "https://shop.test/collections/trays",
  parser: "html-collection",
  productLinkSelector: "a.product",
  context: { merchant: "Shop", currency: "USD", category: "dice-accessories" },
};

const productHtml = (index: number) => index === 2 ? "<html>malformed</html>" : `
  <script type="application/ld+json">${JSON.stringify({
    "@type": "Product", productID: `p${index}`, name: `Tray ${index}`,
    sku: `SKU-${index}`, image: `https://img.test/p${index}.webp`,
    offers: { "@type": "Offer", sku: `SKU-${index}`, price: "10.00", priceCurrency: "USD", availability: "InStock" },
    additionalProperty: [{ "@type": "PropertyValue", name: "Material", value: "Wood" }],
  })}</script>`;

const fakeListingAndProducts = ({ discovered }: { malformedProduct: number; discovered: number }) =>
  async (url: string) => ({
    url, status: 200, headers: {}, fetchedAt: "2026-07-14T00:00:00.000Z",
    cacheKey: url, fromCache: false,
    body: url.endsWith("/trays")
      ? Array.from({ length: discovered }, (_, index) => `<a class="product" href="/products/${index}">Item</a>`).join("")
      : productHtml(Number(url.split("/").pop())),
  });

it("limits admission to five products and isolates one malformed product", async () => {
  const result = await loadCandidateSource(source, {
    limit: 5,
    cacheDir: ".candidate-catalog/test-loader/cache",
    accessCheck: async () => ({ allowed: true, reason: "allowed-by-robots", robotsUrl: "https://shop.test/robots.txt" }),
    fetcher: fakeListingAndProducts({ malformedProduct: 2, discovered: 8 }),
  });
  expect(result.attempted).toBe(5);
  expect(result.records).toHaveLength(4);
  expect(result.failures).toEqual([{ code: "product-parse-failure" }]);
});
```

Add a second test asserting that access denial stops before the listing fetch.

- [ ] **Step 2: Run the loader test and confirm failure**

Run: `npx vitest run tests/candidate-source-loader.test.ts`

Expected: FAIL because `loadCandidateSource` is missing.

- [ ] **Step 3: Implement the loader contract**

```ts
export type SourceLoadResult = {
  records: CandidateRecord[];
  attempted: number;
  failures: Array<{ code: "product-access-failure" | "product-fetch-failure" | "product-parse-failure" }>;
};

export type SourceLoaderOptions = {
  cacheDir: string;
  limit?: number;
  accessCheck?: typeof checkSourceAccess;
  fetcher?: typeof fetchCached;
};

export async function loadCandidateSource(
  source: CandidateSource,
  options: SourceLoaderOptions,
): Promise<SourceLoadResult>;
```

The function must check the collection URL before fetching, preserve document order, slice to `limit` before product-page requests, catch errors inside the product loop, and throw only for collection-level access/fetch/structure failures. Shopify collection objects are parsed independently so one malformed object becomes one failure.

Refactor `ingestCandidates()` to call this loader rather than duplicating listing/product fetch logic.

- [ ] **Step 4: Run loader and ingestion tests**

Run: `npx vitest run tests/candidate-source-loader.test.ts tests/candidate-ingestion.test.ts tests/candidate-access.test.ts`

Expected: PASS, including access-before-fetch and existing cache scoping.

- [ ] **Step 5: Git checkpoint**

Show the three files and request approval before staging. If approved, use commit message `refactor: isolate candidate source loading`.

### Task 4: Five-product source admission evaluator

**Files:**

- Create: `scripts/candidate-catalog/source-admission.ts`
- Create: `tests/candidate-source-admission.test.ts`

- [ ] **Step 1: Write threshold and no-image tests**

```ts
const source: CandidateSource = {
  id: "sample", domain: "shop.test", url: "https://shop.test/collections/sample",
  parser: "html-collection", productLinkSelector: "a.product",
  context: { merchant: "Shop", currency: "USD", category: "dice-accessories" },
};

const record = (index: number, valid: boolean): CandidateRecord => ({
  product: {
    candidateId: `sample-${index}`, sourceProductId: `p${index}`,
    sourceUrl: `https://shop.test/products/${index}`, sourceMerchant: "Shop",
    originalTitle: `Generic Tray ${index}`, presentationTitle: `Generic Tray ${index}`,
    ...(valid ? { sourceSku: `SKU-${index}`, material: "Wood", availabilityText: "In stock" } : {}),
    category: "dice-accessories",
  },
  variants: [{ ...(valid ? { sku: `SKU-${index}`, stock: true } : {}), price: { amount: "10.00", currency: "USD", capturedAt: "2026-07-14T00:00:00.000Z" }, options: {} }],
  optionValues: {}, purchasableCombinations: [{}], images: [{ sourceUrl: `https://img.test/${index}.webp` }],
  audit: { capturedAt: "2026-07-14T00:00:00.000Z", rightsStatus: "unverified-research-only", reviewStatus: "pending", rejectionReasons: [] },
  provenance: { sourceMerchant: "Shop", sourceProductUrl: `https://shop.test/products/${index}`, capturedAt: "2026-07-14T00:00:00.000Z" },
});

const sampleResult = (sampleSize: number, passCount: number): SourceLoadResult => ({
  attempted: sampleSize,
  records: Array.from({ length: sampleSize }, (_, index) => record(index, index < passCount)),
  failures: [],
});

it.each([
  [5, 3, true],
  [5, 2, false],
  [4, 3, true],
  [3, 2, false],
])("samples %i with %i passes", async (sampleSize, passCount, admitted) => {
  const decision = await evaluateSourceAdmission(source, {
    load: async () => sampleResult(sampleSize, passCount),
    audit: auditCandidate,
  });
  expect(decision.admitted).toBe(admitted);
});
```

Add tests for aggregate rejection-code counts and sanitized Markdown without product URLs or descriptions. The `AdmissionDependencies` type contains only `load` and `audit`; the test must also assert that sampled records retain image URLs but acquire no `localPath`, proving the admission API has no image-download hook.

- [ ] **Step 2: Run and confirm failure**

Run: `npx vitest run tests/candidate-source-admission.test.ts`

Expected: FAIL because the evaluator is missing.

- [ ] **Step 3: Implement admission types and threshold**

```ts
export type SourceAdmissionDecision = {
  sourceId: string;
  domain: string;
  sampleSize: number;
  passCount: number;
  passRate: number;
  rejectionCodes: Record<string, number>;
  category: CandidateRecord["product"]["category"];
  estimatedCategoryContribution: number;
  admitted: boolean;
};

export async function evaluateSourceAdmission(source: CandidateSource, deps: AdmissionDependencies) {
  const sample = await deps.load(source, 5);
  const audits = sample.records.map((record, index, records) =>
    deps.audit(record, records.slice(0, index)));
  const passCount = audits.filter((audit) => audit.reviewStatus === "accepted").length;
  const sampleSize = sample.attempted;
  return {
    sourceId: source.id,
    domain: source.domain,
    sampleSize,
    passCount,
    passRate: sampleSize ? passCount / sampleSize : 0,
    rejectionCodes: countCodes(audits, sample.failures),
    category: source.context!.category,
    estimatedCategoryContribution: passCount,
    admitted: sampleSize >= 3 && passCount >= 3 && passCount / sampleSize >= 0.6,
  };
}
```

Export `renderAdmissionMarkdown(decisions)` with only source IDs, domains, counts, categories, rejection codes, and admitted/rejected state.

- [ ] **Step 4: Run admission tests**

Run: `npx vitest run tests/candidate-source-admission.test.ts`

Expected: PASS.

- [ ] **Step 5: Git checkpoint**

Show the two files and request approval before staging. If approved, use commit message `feat: add candidate source admission gate`.

### Task 5: Exact proposed sources and run-scoped admission CLI

**Files:**

- Modify: `scripts/candidate-catalog/sources.ts`
- Create: `scripts/admit-candidate-sources.ts`
- Modify: `package.json`
- Modify: `tests/candidate-source-admission.test.ts`

- [ ] **Step 1: Add a failing configuration test**

Assert that every proposed source uses HTTPS, its declared domain matches the URL, and HTML collections have a product selector. Assert these initial exact entries:

```ts
const expected = [
  "https://www.fanrolldice.com/collections/dice-tray",
  "https://www.fanrolldice.com/collections/dice-bags",
  "https://ultimateguard.com/en/Card-Cases/",
  "https://thebrokentoken.com/collections/card-holders",
  "https://thebrokentoken.com/collections/dice-towers",
  "https://thearmypainter.com/collections/tools",
  "https://thearmypainter.com/collections/brush-sets",
];
expect(proposedSources.map((source) => source.url)).toEqual(expect.arrayContaining(expected));
```

Add the entries with these exact IDs, parsers, and categories:

```ts
export const proposedSources: CandidateSource[] = [
  { id: "fanroll-dice-trays", domain: "www.fanrolldice.com", url: "https://www.fanrolldice.com/collections/dice-tray", parser: "html-collection", productLinkSelector: "a[href*='/products/']", context: { merchant: "FanRoll", currency: "USD", category: "dice-accessories" } },
  { id: "fanroll-dice-bags", domain: "www.fanrolldice.com", url: "https://www.fanrolldice.com/collections/dice-bags", parser: "html-collection", productLinkSelector: "a[href*='/products/']", context: { merchant: "FanRoll", currency: "USD", category: "rpg-accessories" } },
  { id: "ultimate-guard-card-cases", domain: "ultimateguard.com", url: "https://ultimateguard.com/en/Card-Cases/", parser: "html-collection", productLinkSelector: "a.product-name", context: { merchant: "Ultimate Guard", currency: "EUR", category: "card-game-tools" } },
  { id: "broken-token-card-holders", domain: "thebrokentoken.com", url: "https://thebrokentoken.com/collections/card-holders", parser: "html-collection", productLinkSelector: "a[href*='/products/']", context: { merchant: "The Broken Token", currency: "USD", category: "card-game-tools" } },
  { id: "broken-token-dice-towers", domain: "thebrokentoken.com", url: "https://thebrokentoken.com/collections/dice-towers", parser: "html-collection", productLinkSelector: "a[href*='/products/']", context: { merchant: "The Broken Token", currency: "USD", category: "game-night-accessories" } },
  { id: "army-painter-tools", domain: "thearmypainter.com", url: "https://thearmypainter.com/collections/tools", parser: "html-collection", productLinkSelector: "a[href*='/products/']", context: { merchant: "The Army Painter", currency: "USD", category: "miniature-gaming-accessories" } },
  { id: "army-painter-brush-sets", domain: "thearmypainter.com", url: "https://thearmypainter.com/collections/brush-sets", parser: "html-collection", productLinkSelector: "a[href*='/products/']", context: { merchant: "The Army Painter", currency: "USD", category: "miniature-gaming-accessories" } },
];
```

The configured currency is an expected value, not evidence. Every sampled HTML product must expose its own structured `priceCurrency`; the parser compares it to the expected value and fails when it is absent or different. The admission run, not configuration, decides whether an entry is usable. If an endpoint redirects to another locale/currency, its sample fails closed.

- [ ] **Step 2: Run the admission test and confirm failure**

Run: `npx vitest run tests/candidate-source-admission.test.ts`

Expected: FAIL because `proposedSources` and the exact entries are absent.

- [ ] **Step 3: Add proposed sources without changing `approvedSources` semantics**

Export `proposedSources` separately. Do not label a source approved in code before the admission result exists. Franchise, availability, and category filters remain record-level audit rules.

- [ ] **Step 4: Implement the CLI**

```ts
const runId = process.env.CANDIDATE_RUN_ID;
if (!runId || !/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(runId)) {
  throw new Error("CANDIDATE_RUN_ID is required and must be path-safe");
}
const outputDir = join(process.cwd(), ".candidate-catalog", "runs", runId);
const decisions = await admitSources(proposedSources, {
  cacheDir: join(outputDir, "cache"),
});
await mkdir(outputDir, { recursive: true });
await writeFile(join(outputDir, "source-admission.json"), `${JSON.stringify(decisions, null, 2)}\n`);
await writeFile(join(outputDir, "source-admission.md"), renderAdmissionMarkdown(decisions));
if (!decisions.some((decision) => decision.admitted)) process.exitCode = 2;
```

Add `"candidates:admit": "tsx scripts/admit-candidate-sources.ts"` to `package.json`.

- [ ] **Step 5: Run configuration tests and a network-disabled CLI check**

Run: `npx vitest run tests/candidate-source-admission.test.ts`

Expected: PASS.

Run: `npm run candidates:admit`

Expected: exits non-zero with the path-safe `CANDIDATE_RUN_ID` error before network access.

- [ ] **Step 6: Git checkpoint**

Show the four files and request approval before staging. If approved, use commit message `feat: configure private source admission`.

### Task 6: Accepted-only quotas and run-isolated images

**Files:**

- Modify: `scripts/candidate-catalog/ingest.ts`
- Modify: `tests/candidate-ingestion.test.ts`

- [ ] **Step 1: Write failing quota tests**

```ts
const mixedAcceptedRejectedSource = (): CandidateSource => ({
  id: "quota", domain: "shop.test",
  load: async () => {
    const rejected = record("rejected");
    rejected.product.sourceSku = undefined;
    rejected.product.material = undefined;
    rejected.variants[0].sku = undefined;
    return [record("accepted-1"), rejected, record("accepted-2"), record("over-cap")];
  },
});

const acceptedImage = (destination: string): ImageAuditResult => ({
  status: "accepted", reasons: [], sha256: "abc",
  localPath: `${destination}/image.webp`, dimensions: { width: 1600, height: 1600 }, format: "webp",
});

it("counts accepted records only and stops later image audits at quota", async () => {
  const imageIds: string[] = [];
  const result = await ingestCandidates({
    outputDir: ".candidate-catalog/runs/quota-test",
    imageOutputDir: ".candidate-catalog/images/quota-test",
    categoryCaps: { "dice-accessories": 2 },
    sources: [mixedAcceptedRejectedSource()],
    imageAuditor: async (image, destination) => {
      imageIds.push(image.sourceUrl);
      return acceptedImage(destination);
    },
  });
  expect(result.records.filter((record) => record.audit.reviewStatus === "accepted")).toHaveLength(2);
  expect(imageIds).toHaveLength(2);
  expect(result.records.some((record) => record.audit.rejectionReasons.includes("category-imbalance"))).toBe(true);
});
```

- [ ] **Step 2: Run and confirm failure**

Run: `npx vitest run tests/candidate-ingestion.test.ts`

Expected: FAIL because `imageOutputDir` is not supported and current cap counting includes non-rejected records rather than accepted records.

- [ ] **Step 3: Implement explicit private image root and accepted-only count**

Add `imageOutputDir?: string` to `IngestionConfig`. Default it to `path.join(outputDir, "images")` for compatibility. Compute category count using only `audit.reviewStatus === "accepted"`, and set image destination to:

```ts
path.join(imageOutputDir, safeId, parsed.product.sourceProductId)
```

Do not call `auditCandidateImages()` once the accepted count is already at the cap. Keep the later record rejected with `category-imbalance` so source statistics remain complete.

- [ ] **Step 4: Run ingestion and image containment tests**

Run: `npx vitest run tests/candidate-ingestion.test.ts tests/candidate-image-audit.test.ts tests/candidate-image-pipeline.test.ts tests/candidate-preview-assets.test.ts`

Expected: PASS; all paths remain under `.candidate-catalog/images/`.

- [ ] **Step 5: Git checkpoint**

Show the two files and request approval before staging. If approved, use commit message `feat: isolate candidate crawl runs`.

### Task 7: Gate the full crawl on the admission result

**Files:**

- Modify: `scripts/audit-candidate-products.ts`
- Modify: `tests/candidate-ingestion.test.ts`

- [ ] **Step 1: Write a failing admission-filter test**

Extract and test a pure helper:

```ts
expect(selectAdmittedSources(proposedSources, [
  { sourceId: "fanroll-dice-trays", admitted: true },
  { sourceId: "army-painter-tools", admitted: false },
])).toEqual([expect.objectContaining({ id: "fanroll-dice-trays" })]);

expect(() => selectAdmittedSources(proposedSources, [
  { sourceId: "unknown", admitted: true },
])).toThrow(/unknown admitted source/i);
```

- [ ] **Step 2: Run and confirm failure**

Run: `npx vitest run tests/candidate-ingestion.test.ts`

Expected: FAIL because the helper and admission-file gate do not exist.

- [ ] **Step 3: Implement run selection and fail-closed admission loading**

Require the same safe `CANDIDATE_RUN_ID` used by admission. Load `.candidate-catalog/runs/<run-id>/source-admission.json`; fail before crawling if missing or malformed. Select only `admitted: true` source IDs that still exactly match configured IDs. Call:

```ts
await ingestCandidates({
  outputDir: join(process.cwd(), ".candidate-catalog", "runs", runId),
  imageOutputDir: join(process.cwd(), ".candidate-catalog", "images", runId),
  sources: admittedSources,
  categoryCaps: candidateTargets,
  minimumTargets: candidateTargets,
  imageAuditor: downloadAndAuditImage,
});
```

Keep `candidateTargets` at 25 for all five categories. Do not fall back to the old root records or all configured sources.

- [ ] **Step 4: Run focused tests**

Run: `npx vitest run tests/candidate-ingestion.test.ts tests/candidate-access.test.ts`

Expected: PASS.

- [ ] **Step 5: Git checkpoint**

Show the two files and request approval before staging. If approved, use commit message `feat: gate candidate crawl on source admission`.

### Task 8: Verification and approved private network run

**Files:**

- No code files beyond the exact scope above.
- Private ignored outputs only: `.candidate-catalog/runs/<run-id>/` and `.candidate-catalog/images/<run-id>/`.

- [ ] **Step 1: Run focused candidate tests**

Run:

```powershell
npx vitest run tests/candidate-structured-evidence.test.ts tests/candidate-source-loader.test.ts tests/candidate-source-admission.test.ts tests/candidate-html-parser.test.ts tests/candidate-shopify-parser.test.ts tests/candidate-product-audit.test.ts tests/candidate-ingestion.test.ts tests/candidate-image-audit.test.ts tests/candidate-image-pipeline.test.ts tests/candidate-preview-assets.test.ts
```

Expected: PASS.

- [ ] **Step 2: Run complete verification**

Run: `npm run verify`

Expected: all tests, lint, typecheck, public catalog integrity, build, consumer-output scan, internal links, and production safeguards pass.

- [ ] **Step 3: Show network-run scope and request separate approval**

Before network access, report the exact run ID, exact proposed URLs, and private output directories. Do not continue without approval for that run.

- [ ] **Step 4: Run source admission**

Run:

```powershell
$env:CANDIDATE_RUN_ID='structured-2026-07-14'
npm run candidates:admit
```

Expected: `.candidate-catalog/runs/structured-2026-07-14/source-admission.json` and `.md` exist; each source records a decision; no images are downloaded.

- [ ] **Step 5: Review decisions before the full crawl**

Report every source's sample size, pass count, pass rate, category, rejection-code totals, and admitted state. If a category has no plausible admitted source, stop and propose additional exact URLs; never relax the gates.

- [ ] **Step 6: Request approval for admitted-source full crawl**

Show the exact admitted source IDs and private output paths. Do not start the full crawl without explicit approval.

- [ ] **Step 7: Run the admitted-source crawl**

Run:

```powershell
$env:CANDIDATE_RUN_ID='structured-2026-07-14'
$env:CANDIDATE_AUDIT_NETWORK='1'
npm run candidates:audit
```

Expected: private records and images only; 25 accepted per category or an exact shortage report. The earlier root `records.json` remains untouched.

- [ ] **Step 8: Verify the selected run in a separate preview**

Start port 3048 with the selected run's explicit records path and `PRIVATE_CANDIDATE_PREVIEW=1`, without stopping port 3047. Inspect homepage, product grid, product detail, image rendering, equal card stages, title clamps, and bottom-aligned controls. Re-run the production safeguard after preview inspection.

- [ ] **Step 9: Stop before public promotion**

Report the accepted private record IDs and remaining rights/content review issues. Do not modify `src/data/public-products.json`, do not copy images to public assets, and do not stage or commit.

## Plan self-review result

- Every design requirement maps to a task: evidence channels (Task 1), availability/content rules (Task 2), isolation and limits (Task 3), threshold/reporting (Task 4), exact source inputs (Task 5), quotas/private paths (Task 6), admission enforcement (Task 7), and verification/preview boundaries (Task 8).
- Function names and types are consistent across tasks: `loadCandidateSource`, `SourceLoadResult`, `evaluateSourceAdmission`, `SourceAdmissionDecision`, `imageOutputDir`, and `selectAdmittedSources`.
- No public catalog, public image, storefront design, checkout, payment, or merchant-configuration file is in implementation scope.
- Commit steps are conditional checkpoints because the repository-specific rule requires explicit approval before staging or committing.
