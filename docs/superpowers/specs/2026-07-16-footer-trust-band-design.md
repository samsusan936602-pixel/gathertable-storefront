# Footer trust band

## Goal

Update Gathertable's storefront promises and strengthen the footer with a clear, low-profile trust band. Shoppers should see the future payment options and the business's legal identity without mistaking unavailable payment rails for live checkout support.

## Scope

- Change the central return-window configuration from 30 to 7 days so the announcement bar, homepage benefit, product promise copy, FAQ, and return policy stay consistent.
- Add a full-width trust band in the footer between the navigation links and the copyright row.
- Display a payment section with a generic payment/security icon and supported-by-design brand icons for Visa, Mastercard, American Express, PayPal, and Apple Pay. Its copy is derived from conventional payment availability: `Additional payment options coming soon.` when enabled, otherwise `Payment options coming soon.`
- Display the public business details: `LEANGEL VONIX INC`, `Corporation / Colorado`, entity ID `2607071085598B`, `909 Nocturne Dr, Salt Lake City, UT 84116`, and `654-654-9889`.
- Do not publish any driver's-license or personal identity fields.

## Layout and visual design

The trust band uses the existing forest footer, white text, hairline dividers, serif headings, and muted supporting copy. On desktop it is a two-column grid:

1. Payment options on the left: a compact heading with an existing icon-library card/security mark; a short availability disclosure; and five evenly spaced, bordered logo tiles.
2. Business details on the right: legal name and entity type on the first line, followed by entity ID, address, and telephone in compact muted text.

On narrower screens, the sections stack with payment options first. Logo tiles wrap or become a compact grid; legal details remain plain text so no disclosure is hidden behind interaction.

## Data and truthfulness

The payment marks are illustrative only until a payment provider is connected. The display must never call the options "accepted," "available," or "secure checkout" and must retain the `coming soon` disclosure next to the marks. Brand icons should come from a maintained icon library or official assets rather than simulated text marks or handcrafted SVGs.

Colorado is the public jurisdiction for this disclosure. The storefront's public contact phone and business identity will be sourced from the launch configuration, so footer copy and policy content stay synchronized.

## Implementation boundaries

- Extend the launch configuration with the public legal identity, Colorado jurisdiction, legal address, phone number, and planned payment methods.
- Keep checkout behavior unchanged: payment authorization remains simulated and the checkout UI does not claim external payment-provider support.
- Keep all changes within the existing footer, configuration, policy-copy consumers, styling, and focused tests; do not add a new legal page or route.

## Verification

- Add or update tests for the 7-day return claim and footer disclosure.
- Render desktop and mobile footer states and compare spacing, borders, icon sizing, and wrapping against the existing brand system and the supplied payment-reference layout.
- Run `npm run verify` after implementation.
