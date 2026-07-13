# Consumer-Facing Copy Safety Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove internal development language and fake service controls from every generated customer-facing page while preserving working local cart and privacy behavior.

**Architecture:** Enforce public-copy rules at the existing generated-output boundary, replace unavailable service flows with one reusable unavailable-state pattern, and move unresolved operator data into a launch-only configuration that is never imported by the application. Each surface change is driven by component or output tests before implementation.

**Tech Stack:** Next.js 16 static export, React 19, TypeScript, Vitest, Testing Library, Playwright CLI.

## Global Constraints

- Customer-facing output must not contain `demo`, `demonstration`, `test`, `testing`, `placeholder`, or `production` as standalone implementation terms.
- Do not present forms for authentication, support submission, payment, order, or fulfillment without a working backend.
- Preserve browser-local cart and privacy preference behavior.
- Preserve Safe Product Discovery, protected-term sanitization, static export, and existing source-marker scanning.
- Do not invent legal identity, domain, email, address, or legal approval.
- Do not modify `src/data/products.json` or product images.
- Follow TDD and observe every focused test fail for the intended missing behavior before changing production code.
- Do not stage or commit without separate approval of the final exact scope.

## File Map

- Modify `scripts/check-consumer-output.ts` and `tests/consumer-output.test.ts`: enforce public-copy terms in generated HTML/JS.
- Create `src/config/launch.ts` and modify `scripts/check-launch-readiness.ts`: keep private operator blockers outside application output.
- Modify `src/components/checkout-form.tsx`, `src/components/cart-drawer.tsx`, and checkout component tests: replace transactional simulation with an honest unavailable state.
- Modify `src/components/auth-form.tsx`, `src/app/contact/page.tsx`, and create `tests/unavailable-services.test.tsx`: remove fake account and support forms.
- Modify `src/components/cookie-banner.tsx`, `src/app/privacy-choices/page.tsx`, `src/app/faq/page.tsx`, `src/lib/policies.ts`, and `src/app/policies/[slug]/page.tsx`: publish customer-only copy.
- Create `tests/public-copy.test.tsx`: assert public surface copy and absence of fake controls.
- Modify `src/app/globals.css` only if the existing unavailable-state classes need a narrow shared selector.

---

### Task 1: Add the Public-Copy Output Gate

**Files:**
- Modify: `tests/consumer-output.test.ts`
- Modify: `scripts/check-consumer-output.ts`

**Interfaces:**
- Produces: `scanConsumerOutput(root)` findings for protected terms and source markers in HTML/JavaScript, plus standalone internal-copy terms in rendered HTML.

- [ ] **Step 1: Add failing scanner tests**

Add to `tests/consumer-output.test.ts`:

```ts
it("finds standalone internal implementation language case-insensitively", async () => {
  const root = await fixture({ "index.html": "Demo demonstration TEST testing placeholder production" });

  expect(await scanConsumerOutput(root)).toEqual([
    "Demo", "TEST", "demonstration", "placeholder", "production", "testing",
  ].sort().map((match) => ({ file: "index.html", match })));
});

it("allows words that only contain an internal-term sequence", async () => {
  const root = await fixture({
    "index.html": "contest testimonial protesting demography productive",
  });
  expect(await scanConsumerOutput(root)).toEqual([]);
});

it("does not treat dependency JavaScript identifiers as customer copy", async () => {
  const root = await fixture({ "framework.js": "function test(){ return 'production'; }" });
  expect(await scanConsumerOutput(root)).toEqual([]);
});
```

- [ ] **Step 2: Run the focused test and verify red**

Run: `npm test -- tests/consumer-output.test.ts`

Expected: the standalone-term case FAILS because the scanner returns no findings for those words; existing protected-term cases remain green.

- [ ] **Step 3: Extend the scanner pattern minimally**

In `scripts/check-consumer-output.ts`, retain `protectedTerms` for HTML and JavaScript and add an HTML-only pattern:

```ts
const internalCopyTerms = /\b(?:demo|demonstration|test|testing|placeholder|production)\b/giu;
```

After collecting `protectedTerms` for every file, collect `internalCopyTerms` only when `path.extname(file).toLowerCase() === ".html"`. Component tests and Playwright own interactive copy that is not server-rendered into HTML.

- [ ] **Step 4: Run the focused test and verify green**

Run: `npm test -- tests/consumer-output.test.ts`

Expected: all consumer-output tests PASS.

---

### Task 2: Replace Transactional Simulation with Availability Status

**Files:**
- Modify: `tests/checkout-form.test.tsx`
- Modify: `src/components/checkout-form.tsx`
- Modify: `src/components/cart-drawer.tsx`

**Interfaces:**
- Consumes: hydrated cart lines from `useStore()`.
- Produces: empty-cart state or populated-cart availability state; never produces address, delivery, card, or order-completion controls.

- [ ] **Step 1: Replace populated-checkout tests with failing public behavior tests**

In `tests/checkout-form.test.tsx`, keep hydration and empty-cart cases. Replace the populated flow cases with:

```tsx
it("shows an availability status instead of transactional controls", () => {
  store.lines = [{ productId: "tray", variantId: "walnut", title: "Dice Tray", variant: "Walnut", price: 3999, quantity: 1, image: "/tray.jpg" }];
  store.subtotal = 3999;
  render(<CheckoutForm />);

  expect(screen.getByRole("heading", { name: "Online checkout is currently unavailable." })).toBeInTheDocument();
  expect(screen.getByText(/your cart will remain saved in this browser/i)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Continue shopping" })).toHaveAttribute("href", "/shop");
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  expect(screen.queryByText(/demo|test|production/i)).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Run the checkout component test and verify red**

Run: `npm test -- tests/checkout-form.test.tsx`

Expected: FAIL because the current populated cart renders contact fields and internal copy.

- [ ] **Step 3: Reduce `CheckoutForm` to three honest states**

Keep the existing hydration and empty-cart guards. Replace all populated checkout state, validation, totals, steps, summary, and payment markup with:

```tsx
return <section className="checkout-state checkout-unavailable">
  <LockKey aria-hidden="true" />
  <p className="eyebrow">Checkout</p>
  <h1>Online checkout is currently unavailable.</h1>
  <p>Your cart will remain saved in this browser while online purchasing is unavailable.</p>
  <Link href="/shop/" className="button dark">Continue shopping</Link>
</section>;
```

Remove unused `Image`, form state, validation, totals, and completion imports.

- [ ] **Step 4: Update cart drawer customer copy**

Replace the populated drawer action and note with:

```tsx
<Link href="/checkout/" className="button saffron" onClick={() => setCartOpen(false)}>View checkout status</Link>
<p className="demo-note">Online purchasing is currently unavailable.</p>
```

Retain the class name to avoid unrelated CSS work; the generated copy gate validates visible text, not internal class names.

- [ ] **Step 5: Run checkout and cart tests**

Run: `npm test -- tests/checkout-form.test.tsx tests/checkout.test.ts tests/cart.test.ts`

Expected: all focused tests PASS.

---

### Task 3: Remove Fake Account and Contact Forms

**Files:**
- Create: `tests/unavailable-services.test.tsx`
- Modify: `src/components/auth-form.tsx`
- Modify: `src/app/contact/page.tsx`

**Interfaces:**
- Produces: customer-facing unavailable states with real navigation and no form controls.

- [ ] **Step 1: Write failing component tests**

Create `tests/unavailable-services.test.tsx`:

```tsx
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AuthForm } from "@/components/auth-form";
import ContactPage from "@/app/contact/page";

afterEach(cleanup);

describe("unavailable customer services", () => {
  it("does not expose fake account credentials", () => {
    render(<AuthForm />);
    expect(screen.getByRole("heading", { name: "Account access is currently unavailable." })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continue shopping" })).toHaveAttribute("href", "/shop");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByText(/demo|test|production/i)).not.toBeInTheDocument();
  });

  it("does not expose an unconnected support form or address", () => {
    render(<ContactPage />);
    expect(screen.getByRole("heading", { name: "Customer support is currently unavailable." })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Read frequently asked questions" })).toHaveAttribute("href", "/faq");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByText(/@|demo|test|placeholder|production/i)).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the service test and verify red**

Run: `npm test -- tests/unavailable-services.test.tsx`

Expected: both cases FAIL because forms and internal copy are still rendered.

- [ ] **Step 3: Replace `AuthForm` with a static public state**

```tsx
"use client";
import Link from "next/link";
import { UserCircle } from "@phosphor-icons/react";

export function AuthForm() {
  return <div className="auth-success">
    <UserCircle aria-hidden="true" />
    <h1>Account access is currently unavailable.</h1>
    <p>You can continue browsing the full collection and keep items in your cart.</p>
    <Link href="/shop/" className="button dark">Continue shopping</Link>
  </div>;
}
```

- [ ] **Step 4: Replace `ContactPage` with customer help navigation**

Render a `form-page` section with heading `Customer support is currently unavailable.`, a short availability sentence, and links labeled `Read frequently asked questions`, `View shipping information`, and `View returns information` to `/faq/`, `/policies/shipping/`, and `/policies/returns/`. Do not render a `<form>`, input, email address, or hours.

- [ ] **Step 5: Run the service test and verify green**

Run: `npm test -- tests/unavailable-services.test.tsx`

Expected: both cases PASS.

---

### Task 4: Publish Customer-Only Privacy, FAQ, Cookie, and Policy Copy

**Files:**
- Create: `tests/public-copy.test.tsx`
- Modify: `src/components/cookie-banner.tsx`
- Modify: `src/app/privacy-choices/page.tsx`
- Modify: `src/app/faq/page.tsx`
- Modify: `src/lib/policies.ts`
- Modify: `src/app/policies/[slug]/page.tsx`
- Create: `src/config/launch.ts`
- Modify: `scripts/check-launch-readiness.ts`

**Interfaces:**
- Produces: customer-only copy in application routes.
- Produces: `launchIdentity` consumed only by the readiness script.

- [ ] **Step 1: Write failing public-copy tests**

Create `tests/public-copy.test.tsx` to render `CookieBanner`, `PrivacyChoices`, `FaqPage`, and a representative policy page or inspect exported policy strings. Assert the exact new sentences from the specification and assert that joined rendered text does not match `/\b(?:demo|demonstration|test|testing|placeholder|production)\b/i` or `/\[(?:LEGAL COMPANY NAME|COMPANY-DOMAIN)\]/`.

For `CookieBanner`, clear `gathertable-consent`, render, wait for `Cookie choices`, and require: `Optional analytics remain off unless you accept.`

For privacy, require `Your choices apply to this browser.` and, after clicking `Save choices`, `Your privacy choices have been saved for this browser.`

For FAQ, require question `Can I place an order online?` and answer `Online checkout is currently unavailable.`

- [ ] **Step 2: Run the public-copy test and verify red**

Run: `npm test -- tests/public-copy.test.tsx`

Expected: FAIL on the current internal wording and policy placeholders.

- [ ] **Step 3: Replace cookie, privacy, and FAQ copy exactly**

Use these public sentences:

```text
Essential browser storage keeps your cart and privacy choices available. Optional analytics remain off unless you accept.
Your choices apply to this browser.
Your privacy choices have been saved for this browser.
Can I place an order online?
Online checkout is currently unavailable.
```

Leave the cookie actions and privacy checkbox behavior unchanged.

- [ ] **Step 4: Remove policy implementation commentary**

In `src/app/policies/[slug]/page.tsx`, delete `.policy-alert` markup entirely.

Replace `src/lib/policies.ts` with this customer-only policy object:

```ts
export const policies = {
  privacy: { title: "Privacy Policy", updated: "July 13, 2026", sections: [
    ["Information stored in your browser", "Cart contents and privacy choices are stored in your browser so they remain available between visits."],
    ["Your choices", "You can update privacy choices from the Your Privacy Choices page and clear stored information through your browser settings."],
    ["Optional analytics", "Optional analytics remain off unless you accept them through the cookie banner."],
  ]},
  terms: { title: "Terms of Service", updated: "July 13, 2026", sections: [
    ["Website availability", "Product information and website features may change as the collection is updated."],
    ["Online ordering", "Online checkout is currently unavailable, and browsing or adding an item to the cart does not create an order."],
    ["Intellectual property", "Gathertable branding and original site content are protected. Third-party materials remain the property of their respective owners."],
  ]},
  shipping: { title: "Shipping Policy", updated: "July 13, 2026", sections: [
    ["Online ordering", "Online checkout is currently unavailable, so shipping services are not currently offered through this website."],
    ["Future availability", "When online ordering becomes available, delivery methods, timing, and applicable charges will be shown before an order is submitted."],
  ]},
  returns: { title: "Returns & Refunds", updated: "July 13, 2026", sections: [
    ["Online ordering", "Online checkout is currently unavailable, and this website is not currently accepting purchases."],
    ["Future availability", "Return eligibility, instructions, costs, and refund timing will be shown with the applicable purchase terms when online ordering becomes available."],
  ]},
  accessibility: { title: "Accessibility Statement", updated: "July 13, 2026", sections: [
    ["Our commitment", "We aim to provide an inclusive shopping experience with clear structure, keyboard access, visible focus, readable contrast, and responsive layouts."],
    ["Ongoing improvement", "Accessibility is an ongoing practice, and new customer features are reviewed as the website evolves."],
  ]},
  cookies: { title: "Cookie Notice", updated: "July 13, 2026", sections: [
    ["Essential browser storage", "Essential browser storage keeps your cart and privacy choices available between visits."],
    ["Optional analytics", "Optional analytics remain off unless you accept them through the cookie banner."],
    ["Managing choices", "You can update your selection from Your Privacy Choices or clear stored information through your browser settings."],
  ]},
} as const;
```

- [ ] **Step 5: Move launch identity blockers outside application imports**

Create `src/config/launch.ts`:

```ts
export const launchIdentity = {
  legalCompanyName: "[LEGAL COMPANY NAME]",
  companyDomain: "[COMPANY-DOMAIN]",
} as const;
```

Change `scripts/check-launch-readiness.ts` to read only `src/config/launch.ts`, report `Launch blocked: replace legal company name and company domain in src/config/launch.ts`, and exit 1 while either bracketed value remains. No app component imports this module.

- [ ] **Step 6: Run public-copy and launch-readiness tests**

Run: `npm test -- tests/public-copy.test.tsx tests/consumer-output.test.ts`

Run: `npx tsx scripts/check-launch-readiness.ts`

Expected: public-copy and scanner tests PASS; readiness exits 1 with only the launch configuration message.

---

### Task 5: Full Output and Browser Verification

**Files:**
- Verify all changed source and test files.
- Save screenshots under ignored `output/playwright/`.

- [ ] **Step 1: Scan source routes before building**

Run:

```powershell
rg -n -i "\b(demo|demonstration|test|testing|placeholder|production)\b|\[LEGAL COMPANY NAME\]|\[COMPANY-DOMAIN\]" src --glob "*.ts" --glob "*.tsx"
```

Expected: the only bracketed matches are in `src/config/launch.ts`; blocked words may appear in non-consumer implementation identifiers or regex definitions, but not in JSX text or policy content.

- [ ] **Step 2: Run complete automated verification**

Run separately:

```powershell
npm test
npm run lint
npx tsc --noEmit
npm run build
npm run build:production
```

Expected: all tests, lint, types, static generation of 66 pages, protected/source scan, and public-copy scan PASS. The production command exits 1 only because `src/config/launch.ts` contains unresolved identity values.

- [ ] **Step 3: Verify generated output independently**

Run:

```powershell
rg -n -i "\b(demo|demonstration|test|testing|placeholder|production)\b|\[LEGAL COMPANY NAME\]|\[COMPANY-DOMAIN\]" out --glob "*.html"
```

Expected: no matches.

- [ ] **Step 4: Verify customer surfaces with Playwright CLI**

Using the already approved browser workflow, capture and inspect:

1. populated checkout status at 1440×1000 and 390×844;
2. account status at 390×844;
3. contact status at 390×844;
4. cookie banner current-behavior copy;
5. privacy save confirmation;
6. FAQ checkout availability answer;
7. privacy, terms, shipping, returns, accessibility, and cookie policies.

Confirm no fake form controls, internal language, placeholder identity, horizontal overflow, or obscured primary navigation.

- [ ] **Step 5: Report exact scope without staging**

Run `git status --short` and list only the files created or modified by this plan. Do not stage or commit until the owner approves that exact list.
