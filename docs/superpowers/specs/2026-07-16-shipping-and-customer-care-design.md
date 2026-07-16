# Shipping and Customer Care Design

## Goal

Make shipping charges, checkout totals, shipping disclosures, and customer-care links agree with the current storefront capabilities.

## Decisions

- Standard shipping is $6.95 for United States orders below $75.00; orders at or above $75.00 receive free Standard shipping.
- The server calculates shipping from the merchandise subtotal. The browser may show an estimate but must not determine the charged amount.
- Shipping estimates remain 1-3 business days for processing plus 3-7 business days after dispatch, limited to the United States.
- The shipping policy will disclose the configured delivery terms, checkout fees, that address-change requests must be made promptly and are not assured after processing begins, delay/cancellation rights, missing-parcel contact route, and the lack of international shipping.
- Carrier tracking is not configured. The policy and Track order page will state that customers can check order status, while a shipment tracking number is unavailable until a carrier integration is connected.
- "Track order" accepts an order number and the email used for that order, then returns only status, shipping method, and the configured delivery estimate. It never returns addresses, line items, payment data, or another customer's order information.
- "Cancel order" validates the same order-number/email pair and creates a customer-service cancellation request. It does not claim that the order was cancelled or refunded because payment reversal and fulfillment cancellation are not configured.
- The existing unauthenticated order-number API will no longer disclose full order records. Signed-in customers retain access through My orders.

## Customer Care Surface

The footer's Customer care column adds:

1. **My orders** (`/orders/`) for signed-in order history.
2. **Track order** (`/track-order/`) for a guest-safe lookup form and limited result.
3. **Cancel order** (`/cancel-order/`) for a verified cancellation-request form and truthful confirmation state.

Both forms use the existing support-message workflow after ownership is verified. The cancellation form preselects the cancellation topic and writes a structured request message that includes only the submitted order number.

## Service and API Boundaries

- Add a lookup method that matches order number and normalized email.
- Add an authenticated ownership check to the existing single-order GET route.
- Add `POST /api/orders/track` for limited lookup data.
- Add `POST /api/orders/cancel` to verify ownership and submit a cancellation request.
- Keep payment authorization, refund handling, and shipment-carrier integration out of scope.

## Safety and Truthfulness

- The policy is an operational disclosure, not a substitute for jurisdiction-specific legal review.
- Use the FTC mail/internet order requirement as the operational baseline for shipping promises and delay choices.
- Do not show tracking numbers until a carrier adapter is connected.
- Do not change the protected candidate-preview safeguards or catalog filtering.

## Validation

- Unit/API tests cover server-calculated shipping, guest lookup privacy, cancellation-request submission, and authenticated single-order access.
- UI tests cover all Customer care links and the success/error states of both forms.
- Browser checks cover desktop and mobile footer links plus the checkout shipping total.
