# Merchant Readiness and Product Variants Design

## Objective

Prepare Gathertable for merchant review with an English-only, internally consistent storefront, then add meaningful customer-selectable product variants. The work must not invent business facts, operational promises, inventory, or product attributes.

This design targets a broad review baseline informed by Google Merchant Center and payment-provider website requirements. It cannot guarantee approval because reviewers also evaluate external account data, domain ownership, business verification, product feeds, payment processing, and actual fulfillment operations.

## Delivery Sequence

The work is divided into two sequential subsystems:

1. Merchant readiness: business identity, customer service, footer, policies, storefront claims, and readiness validation.
2. Product variants: catalog model, product-page selection, cart behavior, and feed-ready variant identity.

Merchant readiness is completed and verified before variant implementation begins. Checkout payment integration is not part of this design, but the production readiness gate must continue to block review submission while checkout cannot complete a real purchase.

## Merchant Readiness

### Launch Configuration

A private launch configuration is the single source of truth for:

- legal business name and public trading name;
- verified support email and, when supplied, phone number;
- service or business address suitable for public display;
- operating region and supported shipping destinations;
- processing time, delivery estimates, shipping methods, charges, and free-shipping threshold;
- return window, accepted condition, return method, return-shipping responsibility, restocking fees, exchanges, and refund timing;
- public website domain and policy effective date.

Missing required values block the production readiness command. Development builds may continue, but public pages must never render bracketed placeholders, sample identities, or invented values.

### Footer and Customer Service

The footer will provide stable paths to Shop, About, Contact, FAQ, Shipping, Returns & Refunds, Privacy, Terms, Cookie Notice, Accessibility, and Privacy Choices. It will also show the trading name, geographic business location, copyright notice, and at least one genuine direct contact method.

The Contact page will contain actionable customer-service information, expected response time when confirmed, and links to common service topics. It must not display an unavailable form as if it works. If email or another contact channel is not configured, production readiness fails.

The FAQ will answer ordering, payment, order changes, shipping, tracking, returns, damaged or incorrect items, refunds, product availability, and privacy using the same operational values as the policy pages.

### Policies

Policy pages remain public, accessible without an account, and linked from the footer.

- Shipping Policy: destinations, processing time, delivery estimates, carrier or method information, rates or calculation method, tracking, address changes, delays, lost packages, and customs when applicable.
- Returns & Refunds: eligible and excluded items, return window, required condition, initiation method, return address process, return postage, exchanges, restocking fees, damaged or incorrect items, refund method, and processing time.
- Privacy Policy: collected data, purposes, browser storage, service providers, payment handling, retention, security, rights, choices, children's privacy, changes, and contact route.
- Terms of Service: eligibility, product information, pricing, order acceptance, payment, fulfillment, cancellations, returns, prohibited use, intellectual property, disclaimers, liability, governing law, changes, and contact route.
- Cookie Notice: essential storage, optional analytics or advertising only if actually used, consent behavior, and choice management.
- Accessibility Statement: commitment, supported interaction patterns, known limitations when applicable, and an accessibility contact route.

Policy language will be plain English and reflect actual store behavior. Legal review remains the merchant's responsibility.

### Storefront Consistency

Shared operational statements will be generated from launch configuration or shared policy helpers so the product page, cart, checkout, FAQ, and policies cannot drift independently.

Unsupported claims such as free shipping, dispatch times, return windows, payment methods, stock status, secure checkout, or guarantees must be removed or hidden until confirmed. Prices remain in one declared currency throughout the storefront.

The site stays entirely English in navigation, controls, validation, metadata, policies, catalog presentation, and generated consumer output.

### Review Readiness Gate

The production readiness check will fail for:

- missing genuine business identity, domain, address, or contact method;
- incomplete shipping or return configuration;
- unavailable real checkout or conventional payment method;
- public placeholder, internal, staging, demonstration, or testing language;
- non-English public interface copy;
- broken required internal links;
- conflicting shipping, returns, price, currency, availability, or contact statements;
- products presented as purchasable when they cannot be purchased;
- missing required variant identity or invalid option combinations.

The checker reports actionable file or configuration locations. It must not report a review-ready result while checkout remains unavailable.

## Product Variants

### Data Model

The current flat variant shape will be replaced with explicit option definitions and purchasable variant combinations.

Each product may define zero or more option groups such as Color, Size, Material, or Style. Each purchasable variant contains:

- a stable variant ID and SKU;
- exactly one value for every option group;
- price and optional compare-at price;
- availability;
- optional image association;
- optional inventory state when a genuine source exists.

A product with no genuine alternatives remains a single purchasable item and will not display a meaningless "Standard" selector. Variant values must come from supported product data or an explicitly approved catalog-curation source; they will not be inferred from images or invented for visual completeness.

### Product Page Behavior

The product page renders one labeled, accessible selector per option group. The first available complete combination is selected initially. Selection behavior will:

- prevent impossible combinations;
- expose unavailable values without allowing purchase;
- update SKU, price, compare-at price, availability, image, and button state;
- preserve quantity when switching between available variants;
- announce material price or availability changes to assistive technology;
- add the exact selected variant to the cart.

The purchase button is disabled until a valid available combination is selected. Products without options retain a direct purchase action without a selector.

### Cart and Catalog Behavior

Cart identity remains the product ID plus variant ID. Identical variants combine; different variants remain separate lines. Each cart line shows the selected option summary, correct price, and associated image.

Quick Add remains available only for products with a single purchasable variant. Products with multiple variants use a clear "Choose options" path to the product page so the storefront never silently selects a customer preference.

Catalog cards show a price range only when variant prices differ. Availability shown in listings must agree with the selected or purchasable product variants.

### Validation and Failure Handling

Catalog validation rejects:

- duplicate product or variant IDs and SKUs;
- duplicate option names or values;
- variants missing an option value;
- option combinations that do not match their product definitions;
- non-positive or malformed prices;
- a multi-option product with no available combination;
- consumer-visible protected source terms.

Invalid catalog data fails the build with the product and field identified. The interface does not silently repair contradictory commercial data.

## Accessibility and Responsive Behavior

Selectors use semantic buttons, radio groups, or native controls with visible labels, keyboard operation, focus states, selected states, and unavailable states that do not rely on color alone. Footer and policy content maintain readable line lengths, clear heading hierarchy, and usable spacing on mobile and desktop.

## Verification

Implementation follows test-driven development. Verification will cover:

- launch configuration validation and production blocking;
- required footer and service links;
- policy completeness and cross-page consistency;
- English-only rendered output and protected-term scanning;
- internal-link integrity across the static export;
- variant schema validation and sanitization;
- valid, invalid, unavailable, and price-changing selections;
- exact cart identity and line merging;
- Quick Add versus Choose Options behavior;
- responsive and keyboard-accessible rendered flows;
- lint, type checking, unit tests, static build, consumer-output scan, and production readiness behavior.

## Required Merchant Input

Before the storefront can truthfully claim production review readiness, the merchant must supply genuine values for the launch configuration and connect a functioning secure checkout with a conventional payment method. Until then, the readiness gate remains intentionally blocked and no approval guarantee will be stated.

## Out of Scope

- inventing legal identity, address, contact details, policy terms, inventory, or variants;
- legal advice or a guarantee of platform approval;
- Merchant Center, Meta Commerce, or payment-provider account configuration;
- product-feed submission;
- payment processor integration or order-management infrastructure;
- localization beyond English;
- unrelated visual redesigns.
