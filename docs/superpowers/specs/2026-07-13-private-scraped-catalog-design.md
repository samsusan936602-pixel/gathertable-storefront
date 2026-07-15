# Private Scraped Catalog Design

## Objective

Expand the apparent local catalog with 30–40 publicly visible tabletop-accessory products for private evaluation. Copied product data and images are research candidates, not authorized production inventory, and must be mechanically excluded from production output.

## Sources

Initial research targets are Role 4 Initiative, Die Hard Dice, and comparable public tabletop-accessory catalogs with accessible product pages. A source may be crawled only when its public pages and technical controls permit access. Rate limits, robots directives, and access restrictions must be respected; authentication, CAPTCHAs, and anti-bot controls must not be bypassed.

## Candidate Selection

The candidate set should improve weak categories rather than add more near-duplicate dice accessories. Target distribution:

- 8–10 card-game tools;
- 8–10 game-night accessories;
- 8–10 RPG accessories;
- 6–8 miniature-gaming accessories;
- no more than 4 additional dice accessories.

Reject products with protected franchise names or artwork, unclear identity, missing specifications, no usable SKU, unavailable status, misleading claims, subscription terms, safety-sensitive electronics, or obvious duplication of the current catalog.

## Data Captured

Each candidate record stores:

- internal candidate ID and source product URL;
- source merchant and capture timestamp;
- original title and a neutral English presentation title;
- source SKU and variant SKUs;
- source price with currency and capture time;
- category, description, materials, dimensions, weight, package contents, and care information when stated;
- option groups and exact purchasable combinations;
- availability text exactly as observed;
- original image URLs and downloaded local image paths;
- image dimensions and audit results;
- review status and rejection reasons;
- `rightsStatus: "unverified-research-only"`.

Unknown facts remain absent. The scraper must not infer inventory, shipping, materials, measurements, compatibility, or product variants from photographs.

## Image Audit

An accepted primary image must:

- be at least 1200 pixels on its longest edge;
- contain no visible watermark, marketplace badge, promotional text, price overlay, or third-party logo;
- show the product as the clear main subject;
- avoid identifiable people where unnecessary;
- use a supported raster format and decode successfully;
- have no exact-file duplicate in the existing or candidate catalog.

Additional images may show legitimate angles, scale, packaging, or product details. They follow the same watermark and decoding checks. Automated screening may flag uncertain images, but final acceptance requires visual review.

## Storage Boundaries

Raw candidate metadata is stored outside `src/data/products.json`. Candidate images are stored outside the production `public/images/products` directory. Source records and downloaded images keep their unmodified research provenance.

A normalized private presentation layer may rewrite awkward supplier copy into concise English, but must not remove provenance or change factual values.

## Local Storefront Preview

Candidates appear in the normal storefront only when a local environment flag explicitly enables private catalog preview. Candidate cards and pages behave like regular products for layout, filters, variants, images, and cart evaluation.

The preview must not display internal warnings, source names, authorization status, or development terminology inside customer-facing page content. Internal status remains available through scripts and data reports, not the storefront.

Candidate cart lines never create real orders. The existing unavailable checkout boundary remains unchanged.

## Production Fail-Safe

Production readiness fails if any of the following is true:

- private candidate preview is enabled;
- a research-only candidate is included in the production catalog;
- a candidate image is copied into the production asset directory;
- candidate provenance or protected source terms leak into generated HTML or JavaScript;
- the production build detects `rightsStatus: "unverified-research-only"` in a consumer product.

The ordinary development build may render the private preview when explicitly enabled. The default environment keeps it disabled.

## Scraping Workflow

1. Discover public collection and product URLs.
2. Check access rules and use conservative request intervals.
3. Fetch structured product data when a public product endpoint is available; otherwise parse the public HTML.
4. Normalize fields without inventing facts.
5. Download original-resolution candidate images.
6. Run metadata, identity, image-dimension, duplicate, watermark, and protected-term checks.
7. Generate an audit report with accepted, flagged, and rejected candidates.
8. Visually review every accepted primary image.
9. Enable the private local preview only after the audit set is approved.

The scraper must be resumable and cache successful fetches so repeated runs do not unnecessarily request the same pages.

## Verification

Test-driven implementation will cover:

- source parser fixtures and malformed pages;
- SKU, price, option, and variant preservation;
- missing-field behavior without inference;
- category distribution and duplicate detection;
- image download, dimensions, decoding, and audit reasons;
- candidate normalization and English presentation copy;
- local flag behavior;
- production rejection of all research-only candidates;
- consumer-output isolation when preview is disabled;
- cart identity for candidate variants;
- static build behavior in default and private-preview modes.

## Git and Publication Safety

Downloaded research images and raw candidate data are not committed unless the user separately approves their exact scope. They remain ignored by Git by default. Production product data and assets remain unchanged during research ingestion.

## Out of Scope

- bypassing authentication, CAPTCHAs, robots directives, or access controls;
- claiming resale, trademark, copyright, or image-use permission;
- publishing candidate products to a live domain;
- enabling real checkout for candidates;
- fabricating stock, delivery estimates, pricing, specifications, or reviews;
- scraping customer reviews or personal information;
- importing protected franchise merchandise.
