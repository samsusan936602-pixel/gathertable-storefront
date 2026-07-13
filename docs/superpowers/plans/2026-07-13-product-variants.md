# Product Variants Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add honest, accessible product-option selection that updates the exact purchasable variant, price, SKU, image, availability, and cart line.

**Architecture:** Catalog products define option groups separately from purchasable variant combinations. Pure selection helpers resolve partial choices and availability; product UI consumes those helpers, while cards route multi-variant products to selection instead of guessing preferences.

**Tech Stack:** Next.js 16, React 19, TypeScript 5.9, Vitest, Testing Library.

## Global Constraints

- Implement only after the merchant-readiness plan passes its development verification.
- All consumer-visible content is English only.
- Do not invent product options, SKUs, prices, availability, or image relationships.
- A product without genuine alternatives shows no meaningless selector.
- Cart identity is product ID plus variant ID.
- No Git staging or commits without the user's approval of the exact file scope.

---

### Task 1: Variant Catalog Schema and Validation

**Files:**
- Modify: `src/types/catalog.ts`
- Create: `src/lib/product-variants.ts`
- Create: `tests/product-variants.test.ts`
- Modify: `src/lib/products.ts`

**Interfaces:**
- Produces: `ProductOption { name: string; values: string[] }`, `PurchasableVariant { id: string; sku: string; options: Record<string,string>; price: number; compareAtPrice?: number; available: boolean; image?: string }`, `validateProductVariants(product): VariantIssue[]`, and `getDefaultVariant(product)`.

- [ ] **Step 1: Write failing schema and validation tests**

Cover zero-option single variants, one option, multiple options, duplicate IDs/SKUs, duplicate option names/values, missing values, unknown values, duplicate combinations, malformed prices, unavailable-only multi-option products, and missing image references.

- [ ] **Step 2: Verify failure**

Run: `npm test -- tests/product-variants.test.ts`

Expected: FAIL because the new schema and validator do not exist.

- [ ] **Step 3: Implement types, validation, and safe single-item normalization**

Do not synthesize visible "Standard" options. A legacy product with no alternatives becomes one internal purchasable variant whose option map is empty. Throw a build-time error containing product ID and field for invalid catalog data.

- [ ] **Step 4: Verify focused tests and consumer sanitization**

Run: `npm test -- tests/product-variants.test.ts tests/consumer-catalog.test.ts tests/catalog.test.ts`

Expected: PASS.

- [ ] **Step 5: Request exact-scope Git approval**

Proposed scope: the four files listed for this task.

### Task 2: Variant Selection Engine

**Files:**
- Modify: `src/lib/product-variants.ts`
- Create: `tests/variant-selection.test.ts`

**Interfaces:**
- Produces: `resolveVariant(product, selection)`, `getOptionValueState(product, selection, optionName, value)`, and `selectCompatibleValues(product, selection)`.

- [ ] **Step 1: Write failing selection tests**

Assert defaulting to the first available complete combination, exact resolution, impossible combination rejection, compatible selection repair after changing an earlier option, unavailable value state, and distinct price/image/SKU results.

- [ ] **Step 2: Verify failure**

Run: `npm test -- tests/variant-selection.test.ts`

Expected: FAIL because selection helpers do not exist.

- [ ] **Step 3: Implement pure deterministic selection helpers**

Preserve user choices when a compatible available variant exists. Never return an unavailable variant as purchasable. Return `null` for an incomplete or impossible exact selection.

- [ ] **Step 4: Verify focused tests**

Run: `npm test -- tests/variant-selection.test.ts tests/product-variants.test.ts`

Expected: PASS.

- [ ] **Step 5: Request exact-scope Git approval**

Proposed scope: `src/lib/product-variants.ts`, `tests/variant-selection.test.ts`.

### Task 3: Accessible Product-Page Selection

**Files:**
- Create: `src/components/product-options.tsx`
- Modify: `src/components/product-detail.tsx`
- Modify: `src/app/globals.css`
- Create: `tests/product-detail-variants.test.tsx`

**Interfaces:**
- Consumes: selection helpers from `src/lib/product-variants.ts`.
- Produces: labeled option groups and exact selected variant passed to the cart.

- [ ] **Step 1: Write failing interaction tests**

Assert no selector for a zero-option product; labeled radio-style groups for real options; keyboard-selectable values; selected, unavailable, and disabled states; updated SKU, price, compare-at price, image, and purchase total; preserved quantity; live announcement; and exact cart payload.

- [ ] **Step 2: Verify failure**

Run: `npm test -- tests/product-detail-variants.test.tsx`

Expected: FAIL because the page hard-codes a Standard style.

- [ ] **Step 3: Implement the focused option component and integrate it**

Use semantic fieldsets and legends or equivalent accessible radio groups. Disable purchase without an available resolved variant. Keep styling consistent with the existing product page and ensure unavailable values do not rely on color alone.

- [ ] **Step 4: Verify interaction tests**

Run: `npm test -- tests/product-detail-variants.test.tsx tests/cart.test.ts tests/store-provider.test.tsx`

Expected: PASS.

- [ ] **Step 5: Request exact-scope Git approval**

Proposed scope: the four files listed for this task.

### Task 4: Product Cards and Cart Variant Fidelity

**Files:**
- Modify: `src/components/product-card.tsx`
- Modify: `src/components/cart-drawer.tsx`
- Modify: `src/lib/cart.ts`
- Create: `tests/product-card-variants.test.tsx`
- Modify: `tests/cart.test.ts`

**Interfaces:**
- Consumes: `getDefaultVariant`, product option count, and selected variant cart payload.
- Produces: direct Quick Add for one purchasable variant and Choose Options for multiple variants.

- [ ] **Step 1: Write failing card and cart tests**

Assert single-variant Quick Add, multi-variant Choose Options link, no silent default add for customer preferences, price range only for differing prices, separate cart lines for different variants, merged identical variants, and readable selected-option summaries.

- [ ] **Step 2: Verify failure**

Run: `npm test -- tests/product-card-variants.test.tsx tests/cart.test.ts`

Expected: FAIL because cards always add a hard-coded Standard variant.

- [ ] **Step 3: Implement card routing and cart summaries**

Derive price display from purchasable variants. Preserve the existing product-plus-variant identity reducer behavior and format option summaries in catalog order.

- [ ] **Step 4: Verify focused behavior**

Run: `npm test -- tests/product-card-variants.test.tsx tests/cart.test.ts tests/shop-browser.test.tsx`

Expected: PASS.

- [ ] **Step 5: Request exact-scope Git approval**

Proposed scope: the five files listed for this task.

### Task 5: Curate Genuine Variant Data and Verify the Storefront

**Files:**
- Modify only with explicit data-scope approval: `src/data/products.json`
- Modify: `tests/consumer-catalog.test.ts`
- Modify: `tests/public-copy.test.tsx`

**Interfaces:**
- Consumes: verified source attributes or merchant-approved catalog facts.
- Produces: genuine option groups and purchasable combinations for applicable products.

- [ ] **Step 1: Inventory products with source-supported alternatives**

Produce a review list containing product ID, proposed option name, values, variant SKU, price, availability, and evidence source. Do not edit product data until the user approves this exact list.

- [ ] **Step 2: Write failing catalog assertions for the approved list**

Assert each approved product exposes the exact options and combinations and that products without approved alternatives expose no selector.

- [ ] **Step 3: Verify failure**

Run: `npm test -- tests/consumer-catalog.test.ts tests/public-copy.test.tsx`

Expected: FAIL only for the newly approved variant facts not yet present.

- [ ] **Step 4: Apply only approved catalog changes**

Preserve product images and source records. Do not infer additional variants from color words in titles or photographs.

- [ ] **Step 5: Run complete verification**

Run: `npm test`

Expected: all tests PASS.

Run: `npm run lint`

Expected: exit 0.

Run: `npx tsc --noEmit`

Expected: exit 0.

Run: `npm run build`

Expected: static build and all output scans PASS.

- [ ] **Step 6: Perform browser verification**

Check a no-option product, a one-option product, a multi-option product, an unavailable combination, price/image changes, mobile layout, keyboard operation, cart separation, and removal/quantity changes.

- [ ] **Step 7: Request exact-scope Git approval**

Proposed scope: only the approved catalog data and the implementation/test files listed in this plan, excluding unrelated existing changes.
