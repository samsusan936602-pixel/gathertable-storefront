# Private Scraped Catalog Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a resumable private research pipeline that audits 30–40 public tabletop-accessory candidates and optionally previews accepted candidates locally while making production publication impossible.

**Architecture:** Source adapters convert public structured endpoints or HTML into one strict candidate schema. A cached ingestion pipeline downloads research images, runs deterministic audits, and writes ignored candidate data plus a committed audit report; a preview-only catalog adapter reads candidates only behind an explicit local flag, while launch readiness rejects that flag and all research-only records.

**Tech Stack:** TypeScript 5.9, Node.js fetch, Cheerio, Sharp, Zod 4, Next.js 16, React 19, Vitest.

## Global Constraints

- Do not bypass authentication, CAPTCHAs, robots directives, rate limits, or access controls.
- Do not scrape customer reviews or personal information.
- Do not infer missing commercial facts from text patterns or images.
- Every candidate uses `rightsStatus: "unverified-research-only"`.
- Candidate data and downloaded images stay outside production data and asset directories.
- Candidate research artifacts are Git-ignored unless separately approved.
- Private preview is disabled by default and must make production readiness fail when enabled.
- Public-facing candidate presentation is English only and excludes source or internal workflow language.

---

### Task 1: Candidate Schema and Audit Contracts

**Files:**
- Create: `src/types/candidate-catalog.ts`
- Create: `scripts/candidate-catalog/schema.ts`
- Create: `tests/candidate-schema.test.ts`

**Interfaces:**
- Produces: `RawCandidateProduct`, `RawCandidateVariant`, `CandidateImage`, `CandidateAudit`, `CandidateRecord`, and `candidateRecordSchema`.

- [ ] Write failing tests for valid records, missing source URL, missing SKU, malformed currency, invalid option combinations, missing capture time, and any rights status other than `unverified-research-only`.
- [ ] Run `npm test -- tests/candidate-schema.test.ts`; expect failure because the schema does not exist.
- [ ] Implement strict Zod schemas and inferred TypeScript types. Unknown optional facts remain absent; do not supply defaults for stock, dimensions, weight, material, delivery, or compatibility.
- [ ] Run the focused test; expect all candidate-schema tests to pass.

### Task 2: Access Policy and Cached Fetching

**Files:**
- Create: `scripts/candidate-catalog/access.ts`
- Create: `scripts/candidate-catalog/fetch.ts`
- Create: `tests/candidate-access.test.ts`
- Modify: `.gitignore`

**Interfaces:**
- Produces: `checkSourceAccess(url): Promise<AccessDecision>` and `fetchCached(url, options): Promise<CachedResponse>`.

- [ ] Write failing tests using local fixtures for allowed robots paths, disallowed paths, missing robots files, retryable responses, cache hits, request spacing, and permanent HTTP failures.
- [ ] Run `npm test -- tests/candidate-access.test.ts`; expect missing-module failure.
- [ ] Implement a source-specific user agent, robots evaluation, at least 1500ms between requests to the same host, bounded retries for 429/5xx responses, and disk caching under `.candidate-catalog/cache/`.
- [ ] Add `.candidate-catalog/` to `.gitignore`.
- [ ] Run focused tests; expect all access and cache cases to pass.

### Task 3: Shopify-Compatible Public Product Parser

**Files:**
- Create: `scripts/candidate-catalog/shopify-parser.ts`
- Create: `tests/fixtures/candidate-catalog/shopify-product.json`
- Create: `tests/fixtures/candidate-catalog/shopify-product-missing-fields.json`
- Create: `tests/candidate-shopify-parser.test.ts`

**Interfaces:**
- Produces: `parseShopifyCandidate(payload, source): CandidateRecord` so the parser preserves complete provenance, variants, image references, and audit state in one schema-valid research record.

- [ ] Write failing fixture tests asserting exact product ID, source URL, title, description text, currency, price, SKU, option order, variant combinations, availability, image URLs, and absent unknown specifications.
- [ ] Run the focused test and verify the parser is missing.
- [ ] Implement parsing without protected-brand rewriting at the raw layer. Reject products with no stable product ID, no usable SKU across every purchasable variant, or no images.
- [ ] Run focused tests; expect pass.

### Task 4: HTML Product Parser

**Files:**
- Create: `scripts/candidate-catalog/html-parser.ts`
- Create: `tests/fixtures/candidate-catalog/product-page.html`
- Create: `tests/candidate-html-parser.test.ts`

**Interfaces:**
- Produces: `parseHtmlCandidate(html, source): RawCandidateProduct` using JSON-LD first and documented HTML selectors only as fallback.

- [ ] Write failing tests for JSON-LD offers, multiple variants, visible specification tables, missing SKU, malformed JSON-LD, and HTML that contains customer reviews.
- [ ] Run focused tests; expect failure.
- [ ] Implement parsing that ignores review blocks and personal content. Reject unsupported pages instead of guessing fields.
- [ ] Run focused tests; expect pass.

### Task 5: Deterministic Product Audit

**Files:**
- Create: `scripts/candidate-catalog/product-audit.ts`
- Create: `tests/candidate-product-audit.test.ts`

**Interfaces:**
- Produces: `auditCandidate(candidate, existingCatalog): CandidateAudit`.

- [ ] Write failing tests for protected franchises, unsafe electronics, subscription language, missing SKU/specifications, unavailable products, duplicate source URL, duplicate SKU, near-duplicate title, category imbalance, and acceptable generic accessories.
- [ ] Run the focused test; expect failure.
- [ ] Implement explicit rejection codes and no broad subjective scoring. Category targets are card-game tools 8–10, game-night 8–10, RPG 8–10, miniature-gaming 6–8, and no more than 4 dice accessories.
- [ ] Run focused tests; expect pass.

### Task 6: Image Download and Audit

**Files:**
- Create: `scripts/candidate-catalog/image-audit.ts`
- Create: `tests/candidate-image-audit.test.ts`
- Create: `tests/fixtures/candidate-catalog/images/clean-product.png`
- Create: `tests/fixtures/candidate-catalog/images/small-product.png`
- Create: `tests/fixtures/candidate-catalog/images/text-overlay.png`

**Interfaces:**
- Produces: `downloadAndAuditImage(image, destination): Promise<ImageAuditResult>`.

- [ ] Generate controlled fixture images and write failing tests for decode failure, longest edge below 1200px, exact duplicate hashes, unsupported format, and obvious text-overlay flags.
- [ ] Run the focused test; expect failure.
- [ ] Implement Sharp metadata inspection, SHA-256 duplicate detection, safe file names, original-byte preservation, and a conservative overlay heuristic that flags uncertainty for visual review rather than claiming certainty.
- [ ] Run focused tests; expect pass.

### Task 7: Resumable Ingestion and Audit Report

**Files:**
- Create: `scripts/candidate-catalog/sources.ts`
- Create: `scripts/candidate-catalog/ingest.ts`
- Create: `scripts/audit-candidate-products.ts`
- Create: `tests/candidate-ingestion.test.ts`
- Modify: `package.json`

**Interfaces:**
- Produces: `ingestCandidates(config): Promise<IngestionSummary>` and command `npm run candidates:audit`.

- [ ] Write failing tests for cached resume, stable candidate IDs, per-source failures, accepted/flagged/rejected output, category caps, and preservation of prior successful records.
- [ ] Run focused tests; expect failure.
- [ ] Implement source configuration for the approved public catalogs, conservative concurrency of one request per host, raw storage under `.candidate-catalog/raw/`, images under `.candidate-catalog/images/`, normalized records under `.candidate-catalog/records.json`, and a Markdown audit report under `.candidate-catalog/audit.md`.
- [ ] Run focused tests; expect pass.
- [ ] Run `npm run candidates:audit` against public sources and inspect every network error instead of bypassing controls.

### Task 8: English Candidate Presentation Adapter

**Files:**
- Create: `src/lib/candidate-products.ts`
- Create: `tests/candidate-products.test.ts`

**Interfaces:**
- Produces: `loadPreviewCandidates(records): ConsumerProduct[]`.

- [ ] Write failing tests for neutral English titles, concise factual descriptions, exact SKU/price/variant preservation, protected-term rejection, no invented values, and internal/source-field omission.
- [ ] Run focused tests; expect failure.
- [ ] Implement an adapter that accepts only audit-approved records and does not alter factual specifications.
- [ ] Run focused tests; expect pass.

### Task 9: Local-Only Storefront Preview

**Files:**
- Modify: `src/lib/products.ts`
- Modify: `src/config/launch.ts`
- Modify: `scripts/check-launch-readiness.ts`
- Modify: `src/lib/launch-readiness.ts`
- Create: `tests/candidate-preview.test.ts`

**Interfaces:**
- Consumes: `PRIVATE_CANDIDATE_PREVIEW=1` and ignored normalized candidate records.
- Produces: candidate cards/pages only in explicitly enabled local development.

- [ ] Write failing tests proving default exclusion, explicit local inclusion, missing-record failure, production-environment rejection, and launch-readiness rejection when preview is enabled.
- [ ] Run focused tests; expect failure.
- [ ] Implement the flag boundary without copying candidate data into `src/data` or images into `public/images/products`.
- [ ] Run focused tests; expect pass.

### Task 10: Full Verification and Visual Review

**Files:**
- Modify only if an audit defect is found: candidate pipeline files from Tasks 1–9.

- [ ] Run `npm test`; expect all tests to pass.
- [ ] Run `npm run lint`; expect exit 0.
- [ ] Run `npx tsc --noEmit`; expect exit 0.
- [ ] Run `npm run build` with preview disabled; expect build and consumer scans to pass with no candidates in `out`.
- [ ] Run the development server with `PRIVATE_CANDIDATE_PREVIEW=1` and visually inspect every accepted primary image plus representative category, product, variant, search, filter, and cart flows.
- [ ] Run `npm run build:production` with preview enabled; expect failure explicitly identifying private candidate preview.
- [ ] Run `npm run build:production` with preview disabled; expect only the existing genuine merchant-configuration blockers.
- [ ] Present the accepted, flagged, and rejected candidate lists for user approval before any research artifact is committed or promoted.

## Git Scope

Implementation code, tests, fixtures, specification, and plan may be proposed for a focused commit after verification. `.candidate-catalog/` raw data, downloaded images, caches, and audit artifacts remain ignored and require separate exact-scope approval.
