# Safe Product Discovery Design

## Goal

Build the first GATHERTABLE v2 subsystem: a consumer-safe product data boundary with shareable Shop state and predictive search, while preserving the existing visual system and static-export architecture.

## Scope

This subsystem will:

- prevent raw scraped descriptions, source URLs, and protected brand terms from entering browser-delivered JavaScript or rendered HTML;
- centralize search, category filtering, sorting, and prediction in tested pure functions;
- synchronize Shop category, query, and sort state with URL search parameters;
- add a compact predictive-results panel beneath the existing Shop search input;
- add an automated scan that fails when protected terms appear in static consumer output.

It will not:

- fetch new products or rebalance catalog categories;
- add real inventory, accounts, checkout, or Shopify APIs;
- redesign the Shop page or introduce a new design system;
- expose temporary source metadata to consumers;
- solve product variants, wishlist, recently viewed, or sticky add-to-cart in this increment.

## Architecture

### Consumer catalog boundary

`src/lib/products.ts` remains the server-side catalog assembly point, but it must stop passing raw imported product objects through to client components. A focused sanitizer will construct a new consumer product object field by field. Only storefront-required fields may cross the server/client boundary.

Protected-term replacement must run before the consumer object is created. Source URLs, capture timestamps, raw descriptions, and unused raw fields must not be present in serialized props or browser chunks. The original `src/data/products.json` remains unchanged as the source record.

### Product discovery model

A new `src/lib/product-discovery.ts` module will own pure functions for:

- parsing supported URL parameters;
- serializing canonical URL parameters;
- filtering by category and normalized query;
- sorting by featured order or price;
- selecting a bounded predictive result list;
- matching query terms against title, category label, materials, colors, and sanitized description.

The module will accept consumer products and return new arrays without mutating the catalog.

### Shop URL state

`ShopBrowser` will initialize from `useSearchParams`. Category, query, and sort changes will update the current URL through `router.replace` without a page reload or scroll reset.

Canonical behavior:

- omit `category` when it is `all`;
- omit `query` when it is blank after trimming;
- omit `sort` when it is `featured`;
- preserve no unrelated parameters in this first subsystem;
- use stable parameter order: `category`, `query`, `sort`.

Browser back and forward navigation must update the visible controls and results from the URL.

### Predictive search UI

The existing search field remains in place. With a non-empty query, a compact panel appears below it and shows at most five matching products. Each result includes the existing local product image, title, category label, and formatted price. Selecting a result navigates to its product page.

The panel will:

- reuse the existing cream, forest green, saffron, typography, spacing, borders, and product imagery;
- use semantic list and link markup;
- expose an accessible label and result count;
- close when the query is cleared or focus moves outside the search region;
- support keyboard traversal through native links;
- show a concise no-match state without fabricating recommendations.

No new image assets or visual direction are required.

## Data Flow

1. Static page generation imports the raw product archive on the server.
2. The catalog assembler normalizes and sanitizes each record.
3. Only consumer-safe product objects are passed to `ShopBrowser`, product cards, and product pages.
4. `ShopBrowser` parses URL state and calls pure discovery functions.
5. User input updates canonical URL parameters with `router.replace`.
6. The same query drives the product grid and the bounded predictive list.
7. Production build verification scans the exported HTML and JavaScript for protected terms.

## Error And Edge Handling

- Unknown categories fall back to `all` and are removed on the next canonical URL update.
- Unknown sort values fall back to `featured`.
- Query matching is case-insensitive and whitespace-normalized.
- Empty and whitespace-only queries show the normal catalog and no predictive panel.
- Products missing images continue to use the existing storefront fallback image.
- Duplicate product IDs or slugs are treated as catalog-data failures in tests rather than hidden in the UI.
- Static output scanning reports the matched term and output file, then exits non-zero.

## Testing

Development follows red-green-refactor.

Unit tests will verify:

- raw source metadata is absent from consumer products;
- every consumer-facing string is protected-term-safe;
- query normalization and multi-field matching;
- category filtering and all three sort modes;
- predictive results are limited to five and maintain catalog order;
- URL parsing fallbacks and canonical serialization.

Component tests will verify:

- Shop controls initialize from URL state;
- changing category, query, or sort requests the expected canonical URL;
- predictive results appear, link to product pages, and disappear when cleared;
- an empty result set shows the existing no-results state.

Build verification will run the normal static build and scan `out/**/*.html` and `out/**/*.js`. The scan must ignore source files and test fixtures; only consumer-delivered output is in scope.

Browser verification will cover desktop 1440x1024, tablet 768x1024, and mobile 390x844. It will check Shop initialization from a shared URL, predictive search, result navigation, mobile filters, clearing state, and back/forward restoration.

## Acceptance Criteria

- `npm test`, `npm run lint`, and `npm run build` exit successfully.
- The consumer-output scan reports zero protected-term matches.
- Raw source URL and `temporary-source` markers are absent from exported consumer output.
- A URL containing supported category, query, and sort parameters restores the same Shop state after reload.
- Predictive search returns no more than five relevant products and supports normal link navigation.
- Desktop, tablet, and mobile screenshots show no regression to the established GATHERTABLE visual direction.
- `npm run build:production` continues to fail on legal company placeholders.

## Deferred Work

Catalog re-scraping, real category attributes, variants, inventory, recently viewed, wishlist, cart recommendations, unique metadata, structured data, and checkout fixes remain separate v2 subsystems.
