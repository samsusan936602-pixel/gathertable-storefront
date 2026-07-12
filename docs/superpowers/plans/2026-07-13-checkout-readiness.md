# Checkout Readiness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prevent empty carts from entering checkout and make every populated checkout state unmistakably demonstrative rather than transactional.

**Architecture:** Extend the existing store context with a hydration readiness signal, then place a three-way boundary in `CheckoutForm`: restoring, empty, or populated demo checkout. Centralize shipping and total arithmetic in a pure helper so an empty cart can never acquire a shipping charge.

**Tech Stack:** Next.js 16 static export, React 19, TypeScript, Zod, Vitest, Testing Library, Playwright CLI.

## Global Constraints

- Keep the work inside the Checkout Readiness subsystem.
- Preserve Safe Product Discovery, protected-term sanitization, static export, and the consumer-output scanner.
- Do not modify `src/data/products.json` or product images.
- Do not add real payment, tax, shipping, inventory, fulfillment, account, order, or Shopify services.
- Do not invent legal company, domain, address, or support details.
- Follow TDD: create a failing test, observe the intended failure, implement the minimum code, and observe the passing test.
- Do not run `git add` or `git commit` without explicit owner approval of the exact scope.
- Do not commit `.next`, `out`, `output`, `.playwright-cli`, or `tsconfig.tsbuildinfo`.

## File Map

- Modify `src/lib/checkout.ts`: own checkout totals and shipping-threshold arithmetic.
- Modify `src/components/store-provider.tsx`: expose browser-cart hydration readiness.
- Modify `src/components/checkout-form.tsx`: own restoring, empty, populated-demo, and completion presentation.
- Modify `src/app/globals.css`: style only the new checkout restoring, empty, and demo-boundary elements using existing tokens.
- Modify `tests/checkout.test.ts`: cover totals and existing address validation.
- Create `tests/store-provider.test.tsx`: cover hydration readiness and persisted-cart restoration.
- Create `tests/checkout-form.test.tsx`: cover checkout boundaries, progression, and truthful completion copy.

---

### Task 1: Make Checkout Totals Safe by Construction

**Files:**
- Modify: `src/lib/checkout.ts`
- Modify: `tests/checkout.test.ts`

**Interfaces:**
- Consumes: subtotal in integer cents.
- Produces: `getCheckoutTotals(subtotal: number): { subtotal: number; shipping: number; total: number }`.

- [ ] **Step 1: Write failing totals tests**

Add the import and cases to `tests/checkout.test.ts`:

```ts
import { getCheckoutTotals, validateCheckout } from "@/lib/checkout";

describe("checkout totals", () => {
  it("keeps every empty-cart amount at zero", () => {
    expect(getCheckoutTotals(0)).toEqual({ subtotal: 0, shipping: 0, total: 0 });
  });

  it("preserves standard and free-shipping totals for populated carts", () => {
    expect(getCheckoutTotals(4500)).toEqual({ subtotal: 4500, shipping: 795, total: 5295 });
    expect(getCheckoutTotals(7500)).toEqual({ subtotal: 7500, shipping: 0, total: 7500 });
  });
});
```

- [ ] **Step 2: Run the focused test and observe the red state**

Run: `npm test -- tests/checkout.test.ts`

Expected: FAIL because `getCheckoutTotals` is not exported.

- [ ] **Step 3: Add the minimal pure helper**

Append to `src/lib/checkout.ts`:

```ts
export type CheckoutTotals = {
  subtotal: number;
  shipping: number;
  total: number;
};

export function getCheckoutTotals(subtotal: number): CheckoutTotals {
  const safeSubtotal = Math.max(0, subtotal);
  const shipping = safeSubtotal === 0 || safeSubtotal >= 7500 ? 0 : 795;
  return { subtotal: safeSubtotal, shipping, total: safeSubtotal + shipping };
}
```

- [ ] **Step 4: Run the focused test and observe green**

Run: `npm test -- tests/checkout.test.ts`

Expected: all checkout validation and totals tests PASS.

- [ ] **Step 5: Record a Git checkpoint without staging**

Run: `git status --short`

Expected: `src/lib/checkout.ts` and `tests/checkout.test.ts` remain unstaged. Do not commit.

---

### Task 2: Expose Reliable Cart Hydration State

**Files:**
- Modify: `src/components/store-provider.tsx`
- Create: `tests/store-provider.test.tsx`

**Interfaces:**
- Produces: `StoreContextValue.hydrated: boolean` through `useStore()`.
- Guarantees: `hydrated` becomes true after the one-time storage restoration attempt, whether storage is populated, empty, malformed, or unavailable.

- [ ] **Step 1: Write the hydration behavior tests**

Create `tests/store-provider.test.tsx`:

```tsx
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { StoreProvider, useStore } from "@/components/store-provider";

function StoreProbe() {
  const { count, hydrated } = useStore();
  return <p>{hydrated ? `ready:${count}` : "restoring"}</p>;
}

describe("StoreProvider hydration", () => {
  beforeEach(() => localStorage.clear());
  afterEach(cleanup);

  it("reports ready after restoring an empty cart", async () => {
    render(<StoreProvider><StoreProbe /></StoreProvider>);
    expect(await screen.findByText("ready:0")).toBeInTheDocument();
  });

  it("restores persisted lines before reporting the final count", async () => {
    localStorage.setItem("gathertable-cart", JSON.stringify([{
      productId: "tray",
      variantId: "walnut",
      title: "Dice Tray",
      variant: "Walnut",
      price: 3999,
      quantity: 1,
      image: "/tray.jpg",
    }]));

    render(<StoreProvider><StoreProbe /></StoreProvider>);

    await waitFor(() => expect(screen.getByText("ready:1")).toBeInTheDocument());
  });
});
```

- [ ] **Step 2: Run the provider test and observe the red state**

Run: `npm test -- tests/store-provider.test.tsx`

Expected: FAIL because `hydrated` is not part of `StoreContextValue`.

- [ ] **Step 3: Expose the existing hydration state**

In `src/components/store-provider.tsx`, add the property to the context type and memoized value:

```ts
type StoreContextValue = {
  lines: CartLine[];
  subtotal: number;
  count: number;
  cartOpen: boolean;
  hydrated: boolean;
  // existing actions remain unchanged
};
```

```ts
const value = useMemo(() => ({
  lines,
  subtotal: cartSubtotal(lines),
  count: lines.reduce((sum, line) => sum + line.quantity, 0),
  cartOpen,
  hydrated,
  // existing actions remain unchanged
}), [lines, cartOpen, hydrated]);
```

- [ ] **Step 4: Run provider and existing cart tests**

Run: `npm test -- tests/store-provider.test.tsx tests/cart.test.ts`

Expected: both test files PASS with no React act warning.

- [ ] **Step 5: Record a Git checkpoint without staging**

Run: `git status --short`

Expected: the provider and its new test remain unstaged. Do not commit.

---

### Task 3: Gate Checkout and Make Demo Copy Truthful

**Files:**
- Modify: `src/components/checkout-form.tsx`
- Create: `tests/checkout-form.test.tsx`

**Interfaces:**
- Consumes: `useStore()` including `lines`, `subtotal`, `clear`, and `hydrated`.
- Consumes: `getCheckoutTotals(subtotal)` from Task 1.
- Produces: mutually exclusive restoring, empty, populated demo, and completed demo states.

- [ ] **Step 1: Write boundary and copy tests with a controlled store mock**

Create `tests/checkout-form.test.tsx` with a hoisted mutable store fixture:

```tsx
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CheckoutForm } from "@/components/checkout-form";

const store = vi.hoisted(() => ({
  lines: [] as Array<{
    productId: string; variantId: string; title: string; variant: string;
    price: number; quantity: number; image: string;
  }>,
  subtotal: 0,
  hydrated: true,
  clear: vi.fn(),
}));

vi.mock("@/components/store-provider", () => ({ useStore: () => store }));

describe("CheckoutForm readiness", () => {
  beforeEach(() => {
    store.lines = [];
    store.subtotal = 0;
    store.hydrated = true;
    store.clear.mockReset();
  });
  afterEach(cleanup);

  it("shows only a restoring state before cart hydration", () => {
    store.hydrated = false;
    render(<CheckoutForm />);
    expect(screen.getByRole("status")).toHaveTextContent("Restoring your cart");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("keeps an empty cart out of the checkout flow", () => {
    render(<CheckoutForm />);
    expect(screen.getByRole("heading", { name: "Your cart is empty." })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse accessories" })).toHaveAttribute("href", "/shop/");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByText("Shipping")).not.toBeInTheDocument();
    expect(screen.queryByText("Payment")).not.toBeInTheDocument();
  });

  it("labels a populated checkout as a demo before collecting details", () => {
    store.lines = [{ productId: "tray", variantId: "walnut", title: "Dice Tray", variant: "Walnut", price: 3999, quantity: 1, image: "/tray.jpg" }];
    store.subtotal = 3999;
    render(<CheckoutForm />);
    expect(screen.getByText(/interactive demonstration/i)).toHaveTextContent(/does not place an order/i);
    expect(screen.getByRole("textbox", { name: "Email" })).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the component test and observe the red state**

Run: `npm test -- tests/checkout-form.test.tsx`

Expected: FAIL because the component has no hydration branch, empty state, or entry demo notice.

- [ ] **Step 3: Add restoring and empty boundaries before checkout state**

Update the imports and top of `CheckoutForm`:

```tsx
import Link from "next/link";
import { CheckCircle, LockKey, ShoppingBag } from "@phosphor-icons/react";
import { getCheckoutTotals, validateCheckout } from "@/lib/checkout";

export function CheckoutForm() {
  const { lines, subtotal, clear, hydrated } = useStore();
  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);
  const totals = getCheckoutTotals(subtotal);

  if (!hydrated) return (
    <section className="checkout-state checkout-restoring" role="status">
      <p className="eyebrow">Checkout</p>
      <h1>Restoring your cart…</h1>
    </section>
  );

  if (!lines.length) return (
    <section className="checkout-state checkout-empty">
      <ShoppingBag aria-hidden="true" />
      <p className="eyebrow">Checkout</p>
      <h1>Your cart is empty.</h1>
      <p>Add an accessory before starting the checkout demo.</p>
      <Link href="/shop/" className="button dark">Browse accessories</Link>
    </section>
  );
```

Keep the existing validation function and populated layout after these guards. Replace local shipping arithmetic with `totals.shipping` and `totals.total`.

- [ ] **Step 4: Add the entry demo notice and truthful completion copy**

Place this notice above the populated checkout steps:

```tsx
<div className="demo-alert checkout-demo-boundary">
  <LockKey aria-hidden="true" />
  <span><strong>Interactive checkout demo.</strong> This does not place an order, charge a payment method, or reserve inventory.</span>
</div>
```

Change the payment action to:

```tsx
<button className="button saffron">
  Complete checkout demo · {formatMoney(totals.total)}
</button>
```

Replace the completed state with:

```tsx
if (done) return <div className="checkout-success">
  <CheckCircle aria-hidden="true" />
  <p className="eyebrow">Checkout demonstration</p>
  <h1>Demo complete.</h1>
  <p>No order was created, no payment was processed, and no inventory was reserved.</p>
  <Link href="/shop/" className="button dark">Continue shopping</Link>
</div>;
```

- [ ] **Step 5: Extend the component test through payment and completion**

Append a test that populates the mocked store, fills the named fields, advances through delivery and payment, and checks completion:

```tsx
it("completes only a clearly labeled demo", async () => {
  store.lines = [{ productId: "tray", variantId: "walnut", title: "Dice Tray", variant: "Walnut", price: 3999, quantity: 1, image: "/tray.jpg" }];
  store.subtotal = 3999;
  const user = userEvent.setup();
  render(<CheckoutForm />);

  await user.type(screen.getByRole("textbox", { name: "Email" }), "player@example.com");
  await user.type(screen.getByRole("textbox", { name: "First name" }), "Alex");
  await user.type(screen.getByRole("textbox", { name: "Last name" }), "Morgan");
  await user.type(screen.getByRole("textbox", { name: "Address" }), "123 Game Night Ave");
  await user.type(screen.getByRole("textbox", { name: "City" }), "Denver");
  await user.type(screen.getByRole("textbox", { name: "State" }), "CO");
  await user.type(screen.getByRole("textbox", { name: "ZIP" }), "80202");
  await user.click(screen.getByRole("button", { name: "Continue to delivery" }));
  await user.click(screen.getByRole("button", { name: "Continue to payment" }));

  expect(screen.getByRole("button", { name: /complete checkout demo/i })).toBeInTheDocument();
  await user.type(screen.getByLabelText("Card number"), "4242 4242 4242 4242");
  await user.type(screen.getByLabelText("Expiration"), "12 / 30");
  await user.type(screen.getByLabelText("Security code"), "123");
  await user.type(screen.getByLabelText("Name on card"), "Alex Morgan");
  await user.click(screen.getByRole("button", { name: /complete checkout demo/i }));

  expect(store.clear).toHaveBeenCalledOnce();
  expect(screen.getByRole("heading", { name: "Demo complete." })).toBeInTheDocument();
  expect(screen.getByText(/no order was created/i)).toHaveTextContent(/no inventory was reserved/i);
  expect(screen.queryByText(/GT-DEMO|on the way/i)).not.toBeInTheDocument();
});
```

- [ ] **Step 6: Run the checkout component suite**

Run: `npm test -- tests/checkout-form.test.tsx tests/checkout.test.ts tests/store-provider.test.tsx`

Expected: all three files PASS.

- [ ] **Step 7: Record a Git checkpoint without staging**

Run: `git status --short`

Expected: checkout component and tests remain unstaged. Do not commit.

---

### Task 4: Match Existing Visual Language and Verify the Whole Store

**Files:**
- Modify: `src/app/globals.css`
- Verify: `src/components/checkout-form.tsx`
- Create: `tests/checkout-layout-css.test.ts`
- Verify: all existing tests and static output

**Interfaces:**
- Consumes: `.checkout-state`, `.checkout-restoring`, `.checkout-empty`, and `.checkout-demo-boundary` class names from Task 3.
- Produces: responsive checkout presentation using existing `--forest`, `--cream`, `--paper`, `--saffron`, `--clay`, `--muted`, `--display`, and `.button` styles.

- [ ] **Step 1: Add a failing structural CSS test**

Create `tests/checkout-layout-css.test.ts` using the repository's existing CSS-source test pattern:

```ts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

function declarations(selector: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return css.match(new RegExp(`${escaped}\\{([^}]*)\\}`))?.[1] ?? "";
}

describe("checkout readiness layout", () => {
  it("centers restoring and empty checkout states without a fixed width", () => {
    expect(declarations(".checkout-state")).toMatch(/(?:^|;)display:grid(?:;|$)/);
    expect(declarations(".checkout-state")).toMatch(/(?:^|;)text-align:center(?:;|$)/);
    expect(declarations(".checkout-state h1")).toMatch(/font:[^;]*clamp\(/);
  });

  it("keeps the demo boundary icon and copy aligned", () => {
    expect(declarations(".checkout-demo-boundary")).toMatch(/(?:^|;)display:flex(?:;|$)/);
    expect(declarations(".checkout-demo-boundary")).toMatch(/(?:^|;)align-items:flex-start(?:;|$)/);
  });
});
```

Run: `npm test -- tests/checkout-layout-css.test.ts`

Expected: FAIL because the new selectors have no declarations.

- [ ] **Step 2: Add minimal styles using existing design tokens**

Add to `src/app/globals.css`:

```css
.checkout-state{min-height:700px;padding:80px 24px;display:grid;place-items:center;align-content:center;text-align:center;background:var(--paper)}
.checkout-state>svg{width:52px;height:52px;color:var(--clay);margin-bottom:12px}
.checkout-state h1{font:500 clamp(48px,5vw,70px)/.95 var(--display);margin:10px 0 18px}
.checkout-state>p:not(.eyebrow){max-width:520px;color:var(--muted);font-size:16px;margin:0 0 26px}
.checkout-restoring{min-height:520px}
.checkout-demo-boundary{max-width:620px;display:flex;gap:12px;align-items:flex-start}
.checkout-demo-boundary svg{width:20px;height:20px;flex:0 0 auto;margin-top:2px}
.checkout-demo-boundary span,.checkout-demo-boundary strong{display:block}
```

Do not introduce new colors, fonts, decorative assets, layout systems, or animations.

- [ ] **Step 3: Run the complete automated verification set**

Run each command separately:

```powershell
npm test
npm run lint
npx tsc --noEmit
npm run build
rg -n -i "temporary-source|dicegamedepot\.com|darkwoodgaming\.com|pokemon|pokémon|dungeons|magic: the gathering|warhammer" out --glob "*.html" --glob "*.js"
npm run build:production
```

Expected:

- all tests PASS;
- lint and TypeScript exit 0;
- static export produces 66 pages and `Consumer output scan passed.`;
- protected/source scan produces no matches;
- production build exits 1 only with the known legal company and domain placeholder message.

- [ ] **Step 4: Verify the runtime flow with Playwright CLI**

Use the owner-approved Playwright CLI against a local preview of `out/`:

1. At 1440×1000, open `/checkout/` with cleared local storage and capture the empty state.
2. At 768×1024, confirm the empty state reflows without horizontal overflow.
3. At 390×844, confirm the heading, explanatory copy, and Browse accessories action are visible and usable.
4. Add one product through the existing UI, open checkout, and confirm the entry demo notice appears before the contact form.
5. Complete the demo and confirm the final screenshot contains `Demo complete.` and no fictional order number or shipping claim.
6. Inspect each saved screenshot before accepting it.

Save accepted evidence under `output/playwright/` and keep it untracked.

- [ ] **Step 5: Review the exact final change scope**

Run:

```powershell
git status --short
git diff --no-index -- NUL docs/superpowers/specs/2026-07-13-checkout-readiness-design.md
```

Report the final changed-file list to the owner. Do not stage or commit until the owner explicitly confirms that exact scope.
