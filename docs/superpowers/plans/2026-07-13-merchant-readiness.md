# Merchant Readiness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the English-only storefront internally consistent and capable of proving whether it is ready for merchant review without inventing business or fulfillment facts.

**Architecture:** A typed launch configuration owns business identity and operational terms. Policy, service, footer, and purchase-status views consume shared presentation helpers, while a production checker validates required facts, link integrity, public language, and checkout capability.

**Tech Stack:** Next.js 16 static export, React 19, TypeScript 5.9, Zod 4, Vitest, Testing Library, Cheerio.

## Global Constraints

- All consumer-visible content is English only.
- Do not invent legal identity, addresses, contact details, fulfillment terms, or payment capability.
- Development builds may succeed with incomplete private configuration; production readiness must fail with actionable errors.
- Public pages must not render placeholders or internal, staging, demonstration, or testing language.
- Existing protected-source consumer-output checks remain enforced.
- No Git staging or commits without the user's approval of the exact file scope.

---

### Task 1: Typed Launch and Commerce Configuration

**Files:**
- Modify: `src/config/launch.ts`
- Create: `src/lib/launch-readiness.ts`
- Create: `tests/launch-readiness.test.ts`

**Interfaces:**
- Produces: `LaunchConfig`, `launchConfig`, `validateLaunchReadiness(config): ReadinessIssue[]`, and `ReadinessIssue { field: string; message: string }`.

- [ ] **Step 1: Write failing configuration validation tests**

Cover missing legal name, domain, support email, public location, shipping destinations, processing range, delivery range, return window, return method, refund timing, currency, and real checkout capability. Assert a complete fixture returns `[]` and each missing field returns its exact field path.

- [ ] **Step 2: Run the focused test and verify failure**

Run: `npm test -- tests/launch-readiness.test.ts`

Expected: FAIL because `validateLaunchReadiness` and the complete configuration shape do not exist.

- [ ] **Step 3: Implement the typed configuration and pure validator**

Define nested `business`, `contact`, `commerce`, `shipping`, and `returns` values. Keep unavailable genuine values as empty strings or `null` in private configuration. Return every issue in one validation pass; do not throw from the pure validator.

- [ ] **Step 4: Run focused tests**

Run: `npm test -- tests/launch-readiness.test.ts`

Expected: PASS.

- [ ] **Step 5: Request exact-scope Git approval**

Proposed scope: `src/config/launch.ts`, `src/lib/launch-readiness.ts`, `tests/launch-readiness.test.ts`.

### Task 2: Shared Operational Copy

**Files:**
- Create: `src/lib/store-operations.ts`
- Create: `tests/store-operations.test.ts`
- Modify: `src/lib/policies.ts`

**Interfaces:**
- Consumes: `LaunchConfig`.
- Produces: `getStoreOperations(config)` with normalized shipping, returns, contact, currency, and purchase-capability statements; policy sections consume this result.

- [ ] **Step 1: Write failing consistency tests**

Use a complete fixture and assert exact phrases for processing time, delivery estimate, shipping destinations, return window, return postage, refund timing, support email, and checkout availability. Assert the same normalized phrases appear in the relevant policy sections.

- [ ] **Step 2: Verify failure**

Run: `npm test -- tests/store-operations.test.ts tests/public-copy.test.tsx`

Expected: FAIL because shared operational copy does not exist.

- [ ] **Step 3: Implement normalization and policy generation**

Generate only statements supported by configuration. When a development value is absent, expose an honest unavailable state rather than a placeholder. Expand Shipping, Returns & Refunds, Privacy, Terms, Cookie Notice, and Accessibility sections to the fields listed in the specification.

- [ ] **Step 4: Verify focused behavior**

Run: `npm test -- tests/store-operations.test.ts tests/public-copy.test.tsx`

Expected: PASS with no protected or internal public wording.

- [ ] **Step 5: Request exact-scope Git approval**

Proposed scope: `src/lib/store-operations.ts`, `src/lib/policies.ts`, `tests/store-operations.test.ts`, `tests/public-copy.test.tsx`.

### Task 3: Footer, Contact, FAQ, and About Trust Content

**Files:**
- Modify: `src/components/footer.tsx`
- Modify: `src/app/contact/page.tsx`
- Modify: `src/app/faq/page.tsx`
- Modify: `src/app/about/page.tsx`
- Modify: `src/app/globals.css`
- Create: `tests/merchant-trust-pages.test.tsx`

**Interfaces:**
- Consumes: `launchConfig` and `getStoreOperations`.
- Produces: stable public navigation and actionable English customer-service content.

- [ ] **Step 1: Write failing rendered-content tests**

Assert footer links for Shop, About, Contact, FAQ, Shipping, Returns & Refunds, Privacy, Terms, Cookie Notice, Accessibility, and Privacy Choices. Assert genuine configured contact/location output, heading hierarchy, and no unsupported payment/security claims. Assert FAQ coverage for ordering, payment, changes, shipping, tracking, returns, damage, refunds, availability, and privacy.

- [ ] **Step 2: Verify failure**

Run: `npm test -- tests/merchant-trust-pages.test.tsx`

Expected: FAIL on missing links and incomplete service content.

- [ ] **Step 3: Implement trust pages and responsive footer styling**

Render configuration-backed facts and shared operational statements. Use `mailto:` only for a valid configured address. Keep absent services visibly unavailable in development and let production readiness block launch.

- [ ] **Step 4: Verify rendered content**

Run: `npm test -- tests/merchant-trust-pages.test.tsx tests/public-copy.test.tsx`

Expected: PASS.

- [ ] **Step 5: Request exact-scope Git approval**

Proposed scope: the six files listed for this task.

### Task 4: Remove Contradictory Purchase Promises

**Files:**
- Modify: `src/components/product-detail.tsx`
- Modify: `src/components/cart-drawer.tsx`
- Modify: `src/components/checkout-form.tsx`
- Create: `tests/commerce-claims.test.tsx`

**Interfaces:**
- Consumes: `getStoreOperations(launchConfig)`.
- Produces: consistent product, cart, and checkout status statements.

- [ ] **Step 1: Write failing claim-consistency tests**

Assert free-shipping thresholds, dispatch estimates, return windows, and checkout actions appear only when configured and operational. Assert unavailable checkout never exposes an enabled purchase action or describes products as immediately purchasable.

- [ ] **Step 2: Verify failure**

Run: `npm test -- tests/commerce-claims.test.tsx`

Expected: FAIL because product-page promises are hard-coded.

- [ ] **Step 3: Replace hard-coded promises with shared statements**

Render supported facts only. Preserve cart browsing while clearly distinguishing it from order placement.

- [ ] **Step 4: Verify focused tests**

Run: `npm test -- tests/commerce-claims.test.tsx tests/checkout-form.test.tsx tests/unavailable-services.test.tsx`

Expected: PASS.

- [ ] **Step 5: Request exact-scope Git approval**

Proposed scope: the four files listed for this task.

### Task 5: Production Review Gate and Export Integrity

**Files:**
- Modify: `scripts/check-launch-readiness.ts`
- Create: `scripts/check-internal-links.ts`
- Modify: `scripts/check-consumer-output.ts`
- Modify: `package.json`
- Create: `tests/internal-links.test.ts`
- Modify: `tests/consumer-output.test.ts`

**Interfaces:**
- Consumes: `validateLaunchReadiness(launchConfig)` and static `out` directory.
- Produces: nonzero production exit for incomplete configuration, non-English visible copy, broken required links, contradictory claims, or unavailable checkout.

- [ ] **Step 1: Write failing checker tests**

Create temporary exported HTML fixtures for working links, missing targets, fragments, query strings, external URLs, non-English visible text, and allowed asset paths. Assert precise source page and target reporting.

- [ ] **Step 2: Verify failure**

Run: `npm test -- tests/internal-links.test.ts tests/consumer-output.test.ts tests/launch-readiness.test.ts`

Expected: FAIL because link validation and English-only scanning are absent.

- [ ] **Step 3: Implement deterministic gates**

Make pure scanner functions testable. Add `check:internal-links` and invoke it after static generation. Make `build:production` validate launch configuration before building and refuse success while `commerce.checkoutAvailable` is false.

- [ ] **Step 4: Run complete verification**

Run: `npm test`

Expected: all tests PASS.

Run: `npm run lint`

Expected: exit 0.

Run: `npx tsc --noEmit`

Expected: exit 0.

Run: `npm run build`

Expected: static build, consumer-output scan, and link scan PASS.

Run: `npm run build:production`

Expected until genuine merchant data and checkout are configured: FAIL only with actionable readiness issues.

- [ ] **Step 5: Perform browser verification**

Check footer, Contact, FAQ, every policy page, a product page, cart, checkout status, and mobile layouts. Verify keyboard focus order, link destinations, no overflow, and no mixed-language or internal copy.

- [ ] **Step 6: Request exact-scope Git approval**

Proposed scope: the files listed in Tasks 1–5, excluding unrelated existing changes.

