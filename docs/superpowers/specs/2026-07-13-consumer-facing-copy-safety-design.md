# Consumer-Facing Copy Safety Design

## Goal

Make every customer-visible page read like a real storefront. Remove internal development language, fake transactional controls, and launch placeholders from browser output without claiming that unavailable services are operational.

## Problem

The current storefront exposes internal implementation language across checkout, account, contact, privacy, policy, FAQ, cookie, and cart surfaces. Some pages also present forms that appear actionable even though they have no backend. Removing a few words while leaving those controls active would create a more convincing but misleading experience.

## Product Principle

Customer-facing copy describes what the store can do now. A service with no working backend is shown as unavailable and does not expose a fake submission flow. Internal launch blockers remain enforced outside consumer output.

## Scope

### In scope

- Checkout, account, contact, privacy choices, policies, FAQ, cookie banner, and cart drawer.
- Removal of customer-visible internal terms including `demo`, `demonstration`, `test`, `testing`, `placeholder`, and `production` when used as implementation commentary.
- Removal of fake login, registration, support submission, payment, order, and fulfillment interactions.
- Honest unavailable states with useful navigation to working storefront areas.
- Preservation of browser-local cart and privacy preference behavior that already works.
- A build-time consumer-output rule preventing internal implementation language from returning.
- Responsive and accessibility verification for each changed surface.

### Out of scope

- Real authentication, support delivery, order, payment, tax, shipping, inventory, or fulfillment services.
- Shopify integration.
- Inventing a company name, domain, email address, physical address, or legal approval.
- Catalog or product image changes.
- General visual redesign.

## Surface Design

### Checkout

Empty cart behavior remains unchanged: the visitor is directed back to products.

A populated cart no longer exposes contact, delivery, card, or order-completion controls. It displays a page-level heading `Online checkout is currently unavailable.` and explains that purchases cannot be completed online at this time. The page offers a primary action to continue shopping. Cart contents remain stored in the browser so the visitor does not lose selections.

### Cart drawer

The checkout action becomes `View checkout status`. The explanatory line states `Online purchasing is currently unavailable.` The cart, quantities, removal, subtotal, and free-shipping progress remain functional.

### Account

Remove sign-in, registration, password, and success controls. Display `Account access is currently unavailable.` with a short, customer-facing explanation and a link back to shopping.

### Contact

Remove the unconnected form and all placeholder contact details. Display `Customer support is currently unavailable.` with links to FAQ, shipping, and returns information. Do not promise a response channel that does not exist.

### Privacy Choices

Keep the existing local controls because they perform a real browser action. Replace internal language with `Your choices apply to this browser.` After saving, show `Your privacy choices have been saved for this browser.`

### Cookie Banner

Describe current behavior only: essential browser storage retains cart and privacy choices; optional analytics remain off unless accepted. Do not mention a future environment.

### FAQ

Replace the checkout implementation question with a customer availability question. The answer states that online checkout is currently unavailable and does not imply an active order service.

### Policies

Policy pages contain only consumer-readable policy statements. Remove bracketed company details, launch instructions, implementation notes, and future-service language.

Legal identity and contact blockers move to a server-side launch configuration used only by the readiness script. Those placeholder values must never be imported into customer components or static page output. `build:production` continues to fail until real values are supplied.

Policy copy must not invent commitments that depend on unavailable transaction services. Statements about orders, returns, refunds, shipping, and privacy use conditional language tied to services being available, without discussing code or implementation.

## Consumer Output Gate

Extend the existing consumer-output scanner with a separate internal-copy rule. Scan generated HTML and JavaScript using case-insensitive word boundaries for:

- `demo`
- `demonstration`
- `test` and `testing`
- `placeholder`
- `production`

The gate applies only to generated consumer output, not source tests, documentation, package scripts, or developer README content. Ordinary words containing these sequences are not flagged.

The scanner continues to enforce protected franchise and source-marker rules.

## Accessibility

- Unavailable states use a page-level heading and real links.
- Removed services expose no focusable fake controls.
- Privacy controls retain labels and keyboard operation.
- Status confirmation is communicated in text, not color alone.
- Navigation order and visible focus remain consistent with the existing design system.

## Testing

- Add consumer-output scanner tests for each prohibited internal term and word-boundary behavior.
- Add component tests proving checkout, account, and contact expose no fake form controls.
- Update privacy, cookie, FAQ, policy, and cart assertions to require production-quality customer copy without prohibited internal terms.
- Confirm the launch readiness script reads the non-consumer launch configuration and still rejects unresolved operator data.
- Run all existing catalog, discovery, layout, accessibility-interaction, output, lint, type, and build checks.
- Verify changed pages at 1440px, 768px, and 390px using the already approved Playwright CLI workflow.

## Acceptance Criteria

- Generated HTML and JavaScript contain none of the prohibited internal terms.
- No customer-visible route contains bracketed company or domain placeholders.
- Checkout, account, and contact contain no controls that pretend to submit to an unavailable service.
- Cart and privacy controls that work locally remain functional.
- Product discovery, catalog safety, static export, and protected-term scanning continue to pass.
- `npm run build` passes the expanded consumer-output gate.
- `npm run build:production` remains blocked only by unresolved private launch configuration values.
- No file is staged or committed without separate approval of the exact change scope.
