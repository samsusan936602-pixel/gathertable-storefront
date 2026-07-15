# Structured Source Admission Design

**Date:** 2026-07-14

**Status:** Approved in conversation; written specification awaiting user review

## Objective

Admit new public product sources only when a small sample proves that the source can reliably provide enough directly observed facts to produce private candidate records. Build a private pool of at least 25 accepted candidates in each existing storefront category so a later, separate rights and content review can select at least 20 products per category for possible public promotion.

This design does not promote products or images into the public storefront.

## Locked Storefront Constraints

- Public storefront content remains English only.
- Candidate, audit, provenance, source, rights, and review wording remains private.
- No price, SKU, variant, specification, inventory, availability, merchant, payment, shipping, returns, or policy fact may be invented.
- Candidate records, reports, caches, and images remain below ignored `.candidate-catalog/`.
- Candidate images are never copied to `public/images/products/` in this work.
- `src/data/public-products.json` is not modified in this work.
- Production must reject `PRIVATE_CANDIDATE_PREVIEW=1` before reading private records or resolving private asset paths.
- Checkout and conventional payment remain unavailable.
- The existing product-card design and public product images remain unchanged.
- No files are staged or committed without separate approval of the exact Git scope.

## Source Strategy

Use an evidence-first hybrid of brand websites and specialist retailers. A source is not admitted merely because it is public or accessible. It must pass a sample audit using the same fact rules as the full candidate crawl.

The initial source pool is:

- Dice accessories: FanRoll, Miniature Market, and other generic dice-accessory brands that pass sampling.
- Card-game tools: Ultimate Guard, Miniature Market, and non-licensed generic products from Asmodee USA.
- Game-night accessories: The Broken Token, Miniature Market, and generic token/card-tray brands.
- Miniature-gaming accessories: The Army Painter, Miniature Market, and generic Feldherr tools and storage.
- RPG accessories: FanRoll, Miniature Market, and generic character storage, dice-bag, and GM-tool brands.

Exact collection URLs are not admitted by this document. They must pass access, language, structure, and sample checks before being added to the crawler configuration.

## Admission Flow

### 1. Access and structure check

For each exact candidate URL:

- require HTTPS;
- fetch the site's published robots policy and reject any URL that is explicitly disallowed;
- require an HTTP success response;
- require English consumer content;
- require discoverable same-origin product links or a supported collection payload;
- reject authentication, challenge, subscription-only, or unstable search-result endpoints.

### 2. Five-product sample

Fetch the collection entry point once and evaluate at most its first five products in document order. For an HTML listing, fetch at most five discovered product pages. For a self-contained collection payload, parse only its first five product objects. Use the production parser and deterministic product auditor. Do not download product images during admission.

A sampled product passes the fact stage only when it has:

- an English title;
- a stable source product URL and source product identity;
- the actual source merchant;
- a product-level or purchasable-variant SKU;
- an observed price and currency;
- an explicit current availability signal;
- at least one accepted structured specification;
- at least one candidate image URL;
- no protected franchise, unsafe electronics, subscription, or other existing rejection condition.

A source is admitted only when at least three of the five sampled products pass the fact stage. A collection with fewer than five discoverable products is evaluated using all discovered products and must still meet a 60% pass rate with at least three passing products.

### 3. Full private crawl

Only admitted sources enter the full private crawl. The crawler targets 25 accepted candidates for each of:

- `dice-accessories`
- `card-game-tools`
- `game-night-accessories`
- `miniature-gaming-accessories`
- `rpg-accessories`

Fact auditing runs before image downloading. Once a category has 25 accepted records, later products in that category remain visible in source statistics but do not trigger additional image downloads or enter the accepted pool.

## Accepted Specification Evidence

Specifications must be directly represented by source structure. Accepted evidence channels are:

- JSON-LD `additionalProperty` entries;
- JSON-LD or structured offer fields for SKU, price, currency, and availability;
- Shopify variant fields and explicit product options;
- HTML product specification tables;
- HTML definition lists;
- labeled product fields or list items;
- explicit structured Size, Dimensions, Material, Weight, Capacity, Package Contents, Includes, or Compatibility values.

`Color` alone never satisfies the specification gate. Marketing adjectives or prose such as “premium,” “durable,” “ideal for,” or “high quality” never create specifications. Natural-language descriptions are not parsed to infer missing facts. An optional description may be omitted as a whole when it contains protected-franchise, source, policy, shipping, returns, subscription, or other non-product wording that cannot appear in consumer presentation. The raw response remains in the private cache; words are not selectively removed in a way that changes the description's meaning.

## Product Selection Rules

- Licensed characters, logos, franchise-specific artwork, and protected brand properties remain rejected.
- Sold-out, unavailable, discontinued, preorder-only, subscription, and ambiguous-availability products remain rejected.
- Electronics remain rejected.
- Duplicate source URLs and SKUs remain rejected.
- Near-identical products are deduplicated conservatively.
- Color-only differences become variants when the source exposes a valid variant relationship; they do not become separate products.
- Each product belongs to one most-specific existing category.
- Facts from different websites are never combined into one candidate record.

## Components

### Source admission evaluator

An isolated evaluator accepts a candidate source definition plus injected access, fetch, parse, and audit dependencies. It returns a private result containing:

- source ID and domain;
- sample size;
- pass count and pass rate;
- aggregate rejection codes;
- estimated category contribution;
- admitted or rejected status.

It writes a sanitized private admission report below `.candidate-catalog/`. Product-level facts and provenance are not written to public documentation or output.

### Structured evidence extraction

The Shopify and HTML parsers map only approved structured evidence into existing candidate product fields. Source-specific selector configuration is permitted when it identifies explicit fields; it may not reinterpret free-form marketing prose.

### Failure isolation

A malformed product is recorded as a product parsing failure and does not reject the entire collection. Source-level failure is reserved for access denial, unusable collection structure, total fetch failure, or failure to meet the admission threshold.

### Category quota control

Ingestion owns category quotas. Only accepted records count toward the quota. Image auditing does not run after an accepted category reaches 25.

## Private Outputs

The work may create or update only ignored, run-owned private runtime output. Records, reports, raw responses, and caches use a new run directory:

- `.candidate-catalog/runs/<run-id>/source-admission.json`
- `.candidate-catalog/runs/<run-id>/source-admission.md`
- `.candidate-catalog/runs/<run-id>/raw/`
- `.candidate-catalog/runs/<run-id>/cache/`
- `.candidate-catalog/runs/<run-id>/records.json`
- `.candidate-catalog/runs/<run-id>/records.json.bak`
- `.candidate-catalog/runs/<run-id>/audit.md`

Downloaded images use `.candidate-catalog/images/<run-id>/`. This keeps every image private and run-specific while remaining inside the existing private image-audit and preview asset boundary. Candidate records store only paths within that run-specific image directory.

The prior failed audit at the `.candidate-catalog/` root remains untouched. Source admission and the subsequent full crawl use the same run ID so cached sample responses can be reused without mixing the earlier 159 rejected records into the new audit. The preview receives the selected run's explicit `records.json` path; this work does not copy a run over the root audit.

## Error Handling

- Access denial fails closed before product content is fetched.
- An inaccessible product counts as a sample failure.
- A malformed product counts as a product failure and does not abort its collection.
- Missing or ambiguous facts are never filled with defaults.
- A source below the 60% threshold is excluded from the full crawl.
- Category shortages are reported; they do not cause relaxed gates, duplicated products, or invented records.
- All outbound requests, including image audits, share the existing per-host minimum interval of 1.5 seconds.

## Testing

Implementation follows test-driven development and must cover:

- each accepted structured evidence channel;
- rejection of prose-only inferred specifications;
- rejection when Color is the only structured option;
- source admission at three of five passing samples;
- source rejection below the 60% threshold;
- collections with fewer than five products;
- per-product parsing failure isolation;
- access denial before content fetch;
- accepted-only category quota counting;
- no image downloads after a category reaches 25;
- same-host pacing for product and image requests;
- private-only output containment;
- production rejection before private record or asset access;
- public consumer-output scans remaining free of candidate and audit data.

After focused tests, run `npm run verify`. After an approved full crawl, start a separate development preview on port 3048 without stopping or replacing the existing port 3047 process.

## Success Criteria

The source-admission phase succeeds when:

- every configured source has a recorded sample decision;
- every admitted source meets the 60% sample threshold;
- no unapproved source enters the full crawl;
- the full private audit yields at least 25 accepted candidates per category, or reports exact shortages without relaxing gates;
- all private artifacts remain Git-ignored;
- production and public storefront output contain no candidate records or private images;
- all verification commands pass.

Public promotion is a separate task. It requires an exact accepted-product list, rights and content review, an exact public file scope, and explicit approval before any public catalog or image change.
