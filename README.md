# Gathertable Storefront

Static Next.js storefront for tabletop gaming accessories. It includes a 49-product temporary catalog, product/category browsing, persistent cart, demo account and checkout flows, policy pages, privacy controls, and a reusable scraping pipeline.

## Commands

- `npm run dev` — local development server
- `npm test` — catalog, scraper, cart, and checkout tests
- `npm run lint` — ESLint checks
- `npm run build` — static export to `out/`
- `npm run scrape` — refresh temporary products and local WebP images
- `npm run build:production` — launch-gated build; intentionally fails until legal company placeholders are replaced

## Before production

Replace `[LEGAL COMPANY NAME]`, `[COMPANY-DOMAIN]`, the demo checkout/account adapters, temporary product sources, tax/shipping estimates, and all fulfillment assumptions. Then rerun `npm run build:production` and obtain legal review for the final operating model.
