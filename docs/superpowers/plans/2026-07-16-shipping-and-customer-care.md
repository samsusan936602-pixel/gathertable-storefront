# Shipping and Customer Care Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Charge the configured Standard shipping rate below $75, disclose the real shipping process, and add safe self-service order help.

**Architecture:** A shared shipping utility computes the only chargeable shipping amount from the merchandise subtotal; both checkout UI and checkout API use it. Guest order help is limited to a verified order-number/email pair and returns no personal order data; cancellation records a support request rather than mutating an order or payment.

**Tech Stack:** Next.js App Router, React, TypeScript, Vitest, Prisma, Zod.

---

### Task 1: Make the Standard shipping price server-authoritative

**Files:**
- Create: `src/lib/shipping.ts`
- Modify: `src/lib/launch-readiness.ts`
- Modify: `src/config/launch.ts`
- Modify: `src/components/checkout-form.tsx`
- Modify: `src/app/api/checkout/route.ts`
- Test: `tests/shipping.test.ts`
- Test: `tests/checkout.test.ts`

- [ ] **Step 1: Write the failing shipping tests**

```ts
import { describe, expect, it } from "vitest";
import { calculateShippingCents } from "@/lib/shipping";

describe("calculateShippingCents", () => {
  it("charges $6.95 below the free-shipping threshold", () => {
    expect(calculateShippingCents(7_499, { freeShippingThreshold: 75, standardShippingCents: 695 })).toBe(695);
  });

  it("makes shipping free at and above the threshold", () => {
    expect(calculateShippingCents(7_500, { freeShippingThreshold: 75, standardShippingCents: 695 })).toBe(0);
    expect(calculateShippingCents(9_000, { freeShippingThreshold: 75, standardShippingCents: 695 })).toBe(0);
  });
});
```

- [ ] **Step 2: Run the failing test**

Run: `npm test -- tests/shipping.test.ts`

Expected: FAIL because `@/lib/shipping` does not exist.

- [ ] **Step 3: Add shipping configuration and utility**

```ts
// src/lib/shipping.ts
export type ShippingPricing = { freeShippingThreshold: number | null; standardShippingCents: number };

export function calculateShippingCents(subtotalCents: number, pricing: ShippingPricing) {
  if (pricing.freeShippingThreshold !== null && subtotalCents >= pricing.freeShippingThreshold * 100) return 0;
  return pricing.standardShippingCents;
}
```

Add `standardShippingCents: number` to `LaunchConfig["shipping"]`, set `standardShippingCents: 695` in `src/config/launch.ts`, and reject negative values in `validateLaunchReadiness`.

- [ ] **Step 4: Use the utility in both checkout boundaries**

```ts
// checkout form
const shipping = calculateShippingCents(subtotal, launchConfig.shipping);
// body has no shippingCents field

// checkout API
const shippingCents = calculateShippingCents(subtotalCents, launchConfig.shipping);
```

The API must ignore any client-supplied `shippingCents`, calculate the total from its own result, and persist that result.

- [ ] **Step 5: Test and commit**

Run: `npm test -- tests/shipping.test.ts tests/checkout.test.ts tests/checkout-form.test.tsx`

Expected: PASS, including a checkout request with a forged `shippingCents: 0` that still charges 695 cents below $75.

```bash
git add src/lib/shipping.ts src/lib/launch-readiness.ts src/config/launch.ts src/components/checkout-form.tsx src/app/api/checkout/route.ts tests/shipping.test.ts tests/checkout.test.ts
git commit -m "feat: calculate standard shipping on the server"
```

### Task 2: Publish an operationally accurate Shipping Policy

**Files:**
- Modify: `src/lib/store-operations.ts`
- Modify: `src/lib/policies.ts`
- Test: `tests/store-operations.test.ts`
- Test: `tests/storefront-truthfulness.test.tsx`

- [ ] **Step 1: Write the failing policy assertions**

```ts
expect(policies.shipping.sections).toContainEqual(["Shipping charges", "Standard shipping is $6.95 for orders below $75.00. Orders of $75.00 or more receive free Standard shipping."]);
expect(policies.shipping.sections).toContainEqual(["Order status and tracking", "Carrier tracking numbers are not currently available. You can check your order status using Track order."]);
expect(policies.shipping.sections).toContainEqual(["Shipping delays", expect.stringContaining("cancel the order and receive a prompt refund")]);
```

- [ ] **Step 2: Run the failing policy tests**

Run: `npm test -- tests/store-operations.test.ts tests/storefront-truthfulness.test.tsx`

Expected: FAIL because the policy currently contains unavailable placeholders and has no $6.95 disclosure.

- [ ] **Step 3: Replace placeholders with the approved policy content**

The shipping policy must contain these exact operational rules:

```ts
["Shipping charges", "Standard shipping is $6.95 for orders below $75.00. Orders of $75.00 or more receive free Standard shipping."],
["Address changes", "Contact customer service as soon as possible to request an address change. Changes cannot be guaranteed after an order begins processing."],
["Order status and tracking", "Carrier tracking numbers are not currently available. You can check your order status using Track order."],
["Shipping delays", "If we cannot ship within the stated processing and delivery timeframe, we will notify you of the delay and give you the choice to agree to the delay or cancel the unshipped portion of the order for a prompt refund."],
["Missing parcels", "If an order is marked delivered or has not arrived after the delivery estimate, contact customer service with your order number so we can review the shipment."],
["International orders", "We currently ship only within the United States. International shipping, duties, and taxes are not available."],
```

Keep the configured destinations, processing time, delivery estimate, and Standard method sections.

- [ ] **Step 4: Verify and commit**

Run: `npm test -- tests/store-operations.test.ts tests/storefront-truthfulness.test.tsx`

Expected: PASS with 7-day returns unchanged and no unconfigured carrier claim.

```bash
git add src/lib/store-operations.ts src/lib/policies.ts tests/store-operations.test.ts tests/storefront-truthfulness.test.tsx
git commit -m "feat: publish complete shipping policy"
```

### Task 3: Add privacy-safe order-help APIs

**Files:**
- Modify: `src/server/services/types.ts`
- Modify: `src/server/services/orders.ts`
- Modify: `src/app/api/orders/[orderNumber]/route.ts`
- Create: `src/app/api/orders/track/route.ts`
- Create: `src/app/api/orders/cancel/route.ts`
- Test: `tests/order-help-api.test.ts`

- [ ] **Step 1: Write the failing API tests**

```ts
it("returns only a limited order status after order-number and email match", async () => {
  const response = await POST(trackRequest({ orderNumber: "GTH-123", email: "buyer@example.com" }));
  expect(await response.json()).toEqual({ order: { orderNumber: "GTH-123", status: "confirmed", shippingMethod: "standard" } });
});

it("rejects a mismatched email without disclosing whether an order exists", async () => {
  const response = await POST(trackRequest({ orderNumber: "GTH-123", email: "other@example.com" }));
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ error: "Order not found." });
});

it("creates a cancellation support request only after ownership is verified", async () => {
  const response = await POST(cancelRequest({ orderNumber: "GTH-123", email: "buyer@example.com" }));
  expect(response.status).toBe(201);
  expect(mockSupport.submit).toHaveBeenCalledWith(expect.objectContaining({ topic: "Cancel order", email: "buyer@example.com" }));
});

it("does not return a full order record without its signed-in owner", async () => {
  const response = await getOrderByNumber({ orderNumber: "GTH-123", sessionUserId: "another-user" });
  expect(response.status).toBe(404);
});
```

- [ ] **Step 2: Run the failing API test**

Run: `npm test -- tests/order-help-api.test.ts`

Expected: FAIL because the track and cancel routes do not exist.

- [ ] **Step 3: Add order ownership lookup and route protections**

Add `getByNumberAndEmail(orderNumber, email): Promise<OrderSummary | null>` and `getByNumberForUser(orderNumber, userId): Promise<OrderSummary | null>` to `OrderService` and `PrismaOrderService`. The former uses a case-insensitive normalized email comparison; the latter queries the order number and `userId` together. Update `GET /api/orders/[orderNumber]` to require a session and return only the result of `getByNumberForUser`. Implement these schemas and response boundaries:

```ts
const orderHelpSchema = z.object({
  orderNumber: z.string().trim().min(1),
  email: z.email(),
});

// POST /api/orders/track success
{ order: { orderNumber: order.orderNumber, status: order.status, shippingMethod: order.shippingMethod } }
// Both non-match and missing order
{ error: "Order not found." }, 404
```

For `POST /api/orders/cancel`, submit `{ name: `${order.firstName} ${order.lastName}`, email: order.email, topic: "Cancel order", message: `Cancellation request for ${order.orderNumber}.` }` to `SupportService`, then return `{ message: "Cancellation request received. Customer care will confirm whether the order can be cancelled." }` with 201.

- [ ] **Step 4: Verify and commit**

Run: `npm test -- tests/order-help-api.test.ts`

Expected: PASS; neither route returns an address, order lines, payment reference, or a cancellation/refund claim.

```bash
git add src/server/services/types.ts src/server/services/orders.ts src/app/api/orders/[orderNumber]/route.ts src/app/api/orders/track/route.ts src/app/api/orders/cancel/route.ts tests/order-help-api.test.ts
git commit -m "feat: add safe order-help APIs"
```

### Task 4: Add Customer care links and working help pages

**Files:**
- Modify: `src/components/footer.tsx`
- Create: `src/app/track-order/page.tsx`
- Create: `src/app/cancel-order/page.tsx`
- Modify: `src/app/globals.css`
- Test: `tests/merchant-trust-pages.test.tsx`
- Test: `tests/order-help-pages.test.tsx`

- [ ] **Step 1: Write the failing UI tests**

```tsx
expect(screen.getByRole("link", { name: "My orders" })).toHaveAttribute("href", "/orders");
expect(screen.getByRole("link", { name: "Track order" })).toHaveAttribute("href", "/track-order");
expect(screen.getByRole("link", { name: "Cancel order" })).toHaveAttribute("href", "/cancel-order");

render(<TrackOrderPage />);
await user.type(screen.getByLabelText("Order number"), "GTH-123");
await user.type(screen.getByLabelText("Email"), "buyer@example.com");
await user.click(screen.getByRole("button", { name: "Check order" }));
expect(await screen.findByText("Order status: Confirmed")).toBeVisible();
```

- [ ] **Step 2: Run the failing UI tests**

Run: `npm test -- tests/merchant-trust-pages.test.tsx tests/order-help-pages.test.tsx`

Expected: FAIL because the links and pages do not exist.

- [ ] **Step 3: Implement accessible Track order and Cancel order pages**

Each page is a client component with labelled `orderNumber` and `email` inputs, an `aria-live="polite"` result area, an error alert for non-200 responses, and a submit button that is disabled while the request is pending.

```tsx
// Track order success state
<section className="order-help-result" aria-live="polite">
  <p className="eyebrow">Order update</p>
  <h2>Order status: {order.status}</h2>
  <p>Shipping method: {order.shippingMethod}</p>
  <p>Carrier tracking is not available yet. We will email you when shipment details are available.</p>
</section>

// Cancel order success state
<section className="order-help-result" aria-live="polite">
  <p className="eyebrow">Cancellation request</p>
  <h2>Request received.</h2>
  <p>Customer care will confirm by email whether the order can be cancelled. A request does not cancel or refund an order automatically.</p>
</section>
```

Add `My orders`, `Track order`, and `Cancel order` under Customer care in the footer. Add responsive form styles using the existing `.form-page`, `.form-error`, `.button`, and color tokens rather than a new design system.

- [ ] **Step 4: Verify and commit**

Run: `npm test -- tests/merchant-trust-pages.test.tsx tests/order-help-pages.test.tsx`

Expected: PASS; form errors are announced and all three footer links resolve.

```bash
git add src/components/footer.tsx src/app/track-order/page.tsx src/app/cancel-order/page.tsx src/app/globals.css tests/merchant-trust-pages.test.tsx tests/order-help-pages.test.tsx
git commit -m "feat: add customer order-help pages"
```

### Task 5: Run end-to-end verification

**Files:**
- Verify only: `src/app/api/checkout/route.ts`, `src/app/track-order/page.tsx`, `src/app/cancel-order/page.tsx`, `src/components/footer.tsx`

- [ ] **Step 1: Run the full project verification**

Run: `npm run verify`

Expected: all tests, lint, typecheck, catalog integrity, production build, public render, internal-link check, and safeguards pass.

- [ ] **Step 2: Run browser evidence checks**

At desktop and 390px widths, verify the footer has the three Customer care links. Add an item under $75 to the cart and confirm checkout shows $6.95; add items totaling $75 or more and confirm checkout shows $0.00. Submit a known order through Track order and a verified cancellation request; confirm each page reports only the approved truthful state.

- [ ] **Step 3: Confirm no generated or unrelated files are staged**

Run: `git status --short`

Expected: generated `next-env.d.ts`, protected candidate-preview files, and unrelated worktree changes are not staged or committed.
