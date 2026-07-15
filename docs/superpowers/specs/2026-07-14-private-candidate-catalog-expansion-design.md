# Private Candidate Catalog Expansion Design

## Objective

Expand the local, private candidate catalog so that each of the storefront's five existing categories has approximately 25 reviewed candidates. The buffer above the requested minimum of 20 allows low-quality or incomplete records to be rejected without lowering the target.

This work is for internal local review only. It must not add candidate records or candidate images to the public catalog, production build output, or public product assets.

## Approved Workflow

1. Discover public product pages from approved source domains.
2. Check access rules before fetching and do not bypass authentication, paywalls, CAPTCHAs, or explicit access denial.
3. Fetch source pages with rate limits, caching, bounded retries, and source-specific adapters.
4. Store raw normalized records beneath the ignored `.candidate-catalog/` root.
5. Audit every record before accepting it into the private candidate catalog.
6. Download candidate images only beneath `.candidate-catalog/images/` and run local image checks.
7. Expose accepted candidates only through the existing explicit local-development preview path.
8. Keep the production safeguard that rejects `PRIVATE_CANDIDATE_PREVIEW=1` before private records are read.

## Category Targets

The candidate-source category names remain compatible with the existing private schema:

| Candidate category | Storefront category | Target accepted candidates |
| --- | --- | ---: |
| `dice-accessories` | Dice Accessories | 25 |
| `card-game-tools` | Card Game Tools | 25 |
| `game-night-accessories` | Game Night | 25 |
| `miniature-gaming-accessories` | Miniature Gaming | 25 |
| `rpg-accessories` | RPG Accessories | 25 |

The ingestion run reports a target as met only from records whose review status is `accepted`. Flagged, pending, and rejected records do not count.

## Source Discovery And Admission

Sources must be identifiable manufacturers, brands, distributors, or retailers with public product pages. A source is added to `approvedSources` only after a read-only source audit records:

- canonical domain and starting URLs;
- public accessibility and access-check result;
- parser type or adapter requirements;
- merchant identity and currency context;
- category coverage;
- whether product identity, price, SKU, variants, and images are present;
- expected request volume and a conservative rate limit.

Discovery may use search results and public sitemaps, collections, catalogs, or product feeds. Discovery does not authorize public promotion. Rights remain recorded as `unverified-research-only` throughout this design.

## Candidate Record Requirements

Every parsed record must satisfy the existing strict candidate schema. Facts that are absent from the source remain absent; the pipeline must not invent prices, SKUs, variants, specifications, inventory, availability, merchant facts, or fulfillment claims.

An accepted record requires:

- stable candidate and source product identifiers;
- canonical HTTP or HTTPS source URL;
- identifiable source merchant;
- original and presentation titles;
- one of the five approved candidate categories;
- at least one variant with a recorded price amount, currency, and capture time;
- a SKU for every variant not explicitly recorded as unavailable;
- explicit option values and exact purchasable combinations;
- at least one product image URL;
- at least one explicit specification from material, dimensions, weight, package contents, or compatibility;
- matching provenance fields and capture timestamps;
- no rejection condition from the deterministic product audit.

## Product Audit

The deterministic audit runs before a record can count toward a category target. It rejects:

- protected-franchise or character-art language already covered by the current rules;
- electronics and powered-product terms outside the approved catalog scope;
- subscription or recurring-purchase language;
- missing SKU or missing explicit specifications;
- explicit unavailable, sold-out, or discontinued products;
- duplicate source URLs or SKUs;
- exact and near-duplicate titles;
- records beyond a configured category cap.

The expansion changes the ingestion configuration from the small research caps to explicit per-category targets and caps suitable for approximately 25 accepted candidates per category. Existing audit behavior remains deterministic and must not silently rewrite source facts.

## Image Audit

Candidate images are private review material. Each accepted image must:

- decode as PNG, JPEG, WebP, or AVIF;
- have a longest edge of at least 1200 pixels;
- remain beneath `.candidate-catalog/images/`;
- have a recorded SHA-256 hash and dimensions;
- not exactly duplicate an existing private or public image;
- be flagged when metadata or filenames suggest a watermark, logo, or text overlay.

Flagged images do not become public assets. No candidate image is copied into `public/` or any other public product directory under this design.

## Local Preview Isolation

Accepted private records may be viewed only when all of the following are true:

- the runtime is local development;
- `PRIVATE_CANDIDATE_PREVIEW=1` is explicitly set;
- the public catalog module first checks that the runtime is not production;
- only then is the server-only private loader dynamically imported;
- private image paths remain under the private preview route and do not become build assets.

Production modes must immediately reject the preview flag before importing the loader or reading `.candidate-catalog/records.json`. Checkout and conventional payment availability remain `false`.

## Outputs

An ingestion run may write only ignored private runtime artifacts beneath `.candidate-catalog/`:

- `raw/<source-id>.json` for normalized source captures;
- `cache/` for bounded fetch caching;
- `images/` for private audited images;
- `records.json` and `records.json.bak` for the merged candidate catalog;
- `audit.md` for counts, sources, rejection codes, failures, and unmet targets.

Implementation code and tests may be updated only after a separate implementation plan identifies their exact file scope and the user approves that scope. `src/data/public-products.json` and public product image directories are explicitly excluded.

## Error Handling

- A denied source produces `source-access-denied` and is skipped.
- A malformed or incomplete adapter produces a source failure without corrupting existing records.
- A malformed existing catalog falls back to a valid backup and does not overwrite the malformed file.
- Network retries remain bounded and respect retry delays.
- Invalid schema records fail closed.
- Individual source failures do not make other sources lose valid records.
- Target shortfalls are reported by category rather than filled with invented or duplicated products.

## Verification

Implementation verification must cover:

- source access enforcement and rate limiting;
- parser behavior for each admitted source shape;
- strict schema validation;
- duplicate and rejection rules;
- per-category accepted-target accounting;
- image destination confinement, decoding, resolution, hashing, and duplicate checks;
- private preview behavior in development;
- immediate production rejection before private record reads;
- absence of `.candidate-catalog` data, private image paths, and internal review language from production output;
- unchanged public product-card layout and unchanged public assets;
- `checkoutAvailable` and `conventionalPaymentAvailable` remaining `false`.

## Non-Goals

- Publishing candidate records to `src/data/public-products.json`.
- Copying candidate images into public product assets.
- Enabling candidate preview in production or a public review deployment.
- Bypassing access controls or scraping authenticated supplier portals.
- Inferring missing product or merchant facts.
- Enabling checkout, payment, inventory, shipping, returns, or fulfillment claims.

