# Checkout Readiness Design

## Goal

Make the existing static demo checkout honest and safe to enter without implying that Gathertable can accept a real order. The work is limited to the checkout boundary and must preserve the current Safe Product Discovery subsystem, catalog data, static export, and production readiness gate.

## Current Problem

The checkout currently renders its contact form when the cart is empty, adds $7.95 shipping to a $0.00 subtotal, and lets the visitor continue to delivery and payment. Its completion state also shows a fictional order number and says the order is on the way. These behaviors create a false purchase signal even though no order or payment backend exists.

The cart is restored from `localStorage` after the first client render. A checkout decision based only on the initial empty `lines` array would briefly show the wrong empty state to a visitor with a persisted cart.

## Scope

### In scope

- Expose cart hydration readiness from the existing store context.
- Show a stable loading state while persisted cart contents are being restored.
- Replace the empty-cart checkout with a dedicated empty state and a link to `/shop/`.
- Prevent an empty cart from reaching contact, delivery, payment, or completion states.
- Ensure empty-cart shipping and total values are zero at the calculation boundary.
- Add clear demo boundaries at checkout entry, payment, and completion.
- Replace fictional order confirmation language with a truthful demo completion state.
- Add unit and component tests before implementation changes.
- Verify responsive behavior at 1440px, 768px, and 390px.

### Out of scope

- Real payment, tax, shipping, inventory, fulfillment, account, or order services.
- Shopify integration or architecture changes.
- Legal company, domain, address, or support details not provided by the owner.
- Product catalog rewriting or edits to `src/data/products.json`.
- Changes to Safe Product Discovery or protected-term sanitization.
- General visual redesign of the store, product pages, cart drawer, or navigation.

## Chosen Approach

Use a hydration-aware checkout boundary.

`StoreProvider` will expose whether its one-time browser storage restoration has completed. `CheckoutForm` will not decide between empty and populated checkout until that state is ready. After hydration:

- an empty cart renders only the checkout empty state;
- a populated cart renders the existing three-step demo flow.

This avoids a false empty-cart flash for visitors whose carts are restored from browser storage. It also keeps checkout eligibility close to the component that owns the flow without adding a redirect or changing the static routing model.

## User Experience

### Restoring cart

The checkout content area displays a quiet, non-interactive loading message while the browser cart is restored. It must not show totals, fields, or a checkout action during this state.

### Empty cart

The page displays a single focused state using the existing Gathertable typography, color tokens, button styles, and empty-cart tone. It contains:

- a clear heading that the cart is empty;
- a short explanation that items are needed before the checkout demo can begin;
- one primary link to browse accessories at `/shop/`.

The page does not display contact fields, checkout steps, shipping, totals, delivery options, or payment controls.

### Populated demo checkout

The current contact, delivery, and payment progression remains available. A visible notice at the start states that this is an interactive demonstration and that it does not place an order, charge a payment method, or reserve inventory.

The payment action is labeled `Complete checkout demo`. The payment-stage notice remains adjacent to the test card fields and uses the same facts as the entry notice.

### Demo completion

The completion state uses the heading `Demo complete.` It does not display an order number, shipping confirmation, or fulfillment language. It states that no order was created, no payment was processed, and no inventory was reserved. The existing link back to shopping remains.

## State and Data Flow

1. `StoreProvider` initializes with an empty line array and `hydrated: false`.
2. Its existing mount effect restores valid persisted cart lines when available.
3. The provider marks `hydrated: true` after the restoration attempt, including when storage is empty or invalid.
4. `CheckoutForm` renders a loading state while `hydrated` is false.
5. When hydrated, `CheckoutForm` branches on whether `lines.length` is zero.
6. Empty carts render the dedicated empty state and cannot instantiate the checkout forms.
7. Populated carts use the current step state and validation path.
8. Completing the demo clears the cart and shows the truthful demo completion state.

Checkout totals will be calculated by a pure helper. For an empty cart it returns a zero subtotal, zero shipping, and zero total. For a populated cart it preserves the current free-shipping threshold and standard shipping estimate.

## Accessibility

- The loading state communicates its purpose in text and does not expose inactive form controls.
- The empty state uses a page-level heading and a real link for navigation.
- Demo notices are text, not color-only indicators.
- Existing labels and semantic form controls remain intact for populated checkout.
- Step changes retain a clear heading for the new stage.
- No automatic redirect is used, avoiding an unexpected context change.
- Visual verification does not constitute full WCAG conformance; keyboard behavior and accessible names will be covered by component tests and browser checks.

## Error Handling

- Missing, malformed, or inaccessible browser storage resolves to an empty hydrated cart, matching current provider behavior.
- Invalid contact information remains on the contact step and displays the existing field-level validation messages.
- Empty-cart access is handled as a normal state, not an error page.
- Production readiness remains blocked by the existing company placeholders until real operator information is supplied.

## Test-Driven Implementation

Tests will be added before production code changes.

1. A totals test proves that an empty cart has zero shipping and zero total.
2. A checkout component test proves that the pre-hydration state exposes no checkout form.
3. A checkout component test proves that an empty hydrated cart shows the browse action and no contact, delivery, or payment controls.
4. A populated-cart test proves that the contact step remains available after hydration.
5. A demo-flow test proves that valid contact details can reach delivery and payment only with a populated cart.
6. A completion test proves that the final copy contains no fictional order number, shipment claim, charge claim, or inventory reservation claim.
7. Existing cart, catalog, discovery, consumer-output, layout, lint, type, and build checks must continue to pass.

## Verification and Acceptance Criteria

- Direct access to `/checkout/` with an empty browser cart shows only the empty state.
- Empty checkout never shows a non-zero shipping charge or total.
- Empty checkout cannot reach delivery or payment through keyboard, pointer, or form submission.
- A restored non-empty cart does not flash the empty state before the checkout flow appears.
- Populated checkout clearly identifies itself as a demo before personal details are requested.
- The final state says no order was created, no payment was processed, and no inventory was reserved.
- No fictional order number or `on the way` language remains in consumer output.
- Desktop, tablet, and mobile layouts have no horizontal overflow or obscured primary action.
- `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`, and the consumer-output scan pass.
- `npm run build:production` continues to fail only because the real company and domain placeholders remain unresolved.

## Git and Artifact Constraints

- Do not run `git add` or `git commit` without the owner's explicit approval of the exact scope.
- Do not commit generated artifacts including `.next`, `out`, `output`, `.playwright-cli`, or `tsconfig.tsbuildinfo`.
- Do not delete or overwrite existing catalog data, product images, documentation, or tests.
