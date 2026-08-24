# Footer Trust Band Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish a 7-day return promise and a responsive footer trust band with clearly future-facing payment marks and the approved Colorado business disclosure.

**Architecture:** Keep merchant disclosures in `launchConfig`, so the header, policy-copy utilities, and footer consume the same return and business data. Extend the existing `Footer` component with a semantically labelled trust band and use maintained brand icons rather than manually drawn logos; the checkout implementation remains unchanged.

**Tech Stack:** Next.js App Router, React 19, TypeScript, `@phosphor-icons/react`, `react-icons`, Vitest, Testing Library, CSS in `src/app/globals.css`.

---

## File structure

- `package.json` and `package-lock.json`: add the maintained payment-brand icon package.
- `src/lib/launch-readiness.ts`: define optional public legal-detail and planned-payment types on `LaunchConfig` without changing the requirements for existing readiness-test fixtures.
- `src/config/launch.ts`: hold the approved 7-day return window, Colorado legal disclosure, public phone number, and five planned payment methods.
- `src/components/footer.tsx`: render the accessible, truthfully-labelled payment and legal disclosure sections.
- `src/app/globals.css`: style the desktop two-column trust band and its mobile stacked state using existing footer tokens.
- `tests/storefront-truthfulness.test.tsx`: assert the configured 7-day return promise.
- `tests/merchant-trust-pages.test.tsx`: assert the public disclosure, future-payment wording, accessibility labels, and absence of misleading payment copy.

### Task 1: Capture the new public claims in tests

**Files:**
- Modify: `tests/storefront-truthfulness.test.tsx`
- Modify: `tests/merchant-trust-pages.test.tsx`

- [ ] **Step 1: Replace the return-window expectation with the required claim.**

```tsx
expect(screen.getAllByText(/7-day returns/).length).toBeGreaterThanOrEqual(1);
expect(screen.queryByText(/30-day returns/)).not.toBeInTheDocument();
```

- [ ] **Step 2: Add a footer trust-band test before implementing the UI.**

```tsx
it("discloses planned payment options and the public Colorado business identity", () => {
  render(<Footer />);

  expect(screen.getByText("Payment options coming soon.")).toBeInTheDocument();
  expect(screen.getByText("LEANGEL VONIX INC")).toBeInTheDocument();
  expect(screen.getByText("Corporation / Colorado")).toBeInTheDocument();
  expect(screen.getByText("Entity ID: 2607071085598B")).toBeInTheDocument();
  expect(screen.getByText("909 Nocturne Dr, Salt Lake City, UT 84116")).toBeInTheDocument();
  expect(screen.getByText("654-654-9889")).toBeInTheDocument();
  for (const name of ["Visa", "Mastercard", "American Express", "PayPal", "Apple Pay"]) {
    expect(screen.getByRole("img", { name })).toBeInTheDocument();
  }
  expect(document.body).not.toHaveTextContent(/secure payment|accepted payment methods|guaranteed approval/i);
});
```

- [ ] **Step 3: Run the focused tests and confirm they fail for the missing 7-day copy and trust-band elements.**

Run: `npm test -- tests/storefront-truthfulness.test.tsx tests/merchant-trust-pages.test.tsx`

Expected: FAIL because the app still emits `30-day returns` and the footer does not yet contain the new payment or business details.

### Task 2: Add typed merchant data and official brand icons

**Files:**
- Modify: `package.json`
- Modify: `package-lock.json`
- Modify: `src/lib/launch-readiness.ts`
- Modify: `src/config/launch.ts`

- [ ] **Step 1: Add the icon package as a runtime dependency.**

Run: `npm install react-icons`

Expected: `package.json` lists `react-icons` in `dependencies`, and the lockfile contains the resolved package.

- [ ] **Step 2: Add optional, display-only legal and planned-payment types to the configuration contract.**

```ts
export type PlannedPaymentMethod = "visa" | "mastercard" | "american-express" | "paypal" | "apple-pay";

export type LaunchConfig = {
  privateCandidatePreview?: boolean;
  business: {
    legalName: string;
    tradingName: string;
    domain: string;
    publicLocation: string;
    legalDetails?: {
      entityType: string;
      jurisdiction: string;
      entityId: string;
      legalAddress: string;
    };
  };
  contact: { supportEmail: string; phone: string | null };
  commerce: {
    currency: string;
    checkoutAvailable: boolean;
    conventionalPaymentAvailable: boolean;
    plannedPaymentMethods?: PlannedPaymentMethod[];
  };
  shipping: {
    destinations: string[];
    processingBusinessDays: DayRange | null;
    deliveryBusinessDays: DayRange | null;
    methods: string[];
    freeShippingThreshold: number | null;
  };
  returns: {
    windowDays: number | null;
    acceptedCondition: string;
    method: string;
    returnShippingResponsibility: string;
    restockingFee: number | null;
    exchangesAccepted: boolean;
    refundBusinessDays: DayRange | null;
  };
  policyEffectiveDate: string;
};
```

Keep both additions optional: they are public footer-disclosure data, not prerequisites for checkout readiness, so the existing focused test fixtures continue to represent valid configurations.

- [ ] **Step 3: Populate the launch configuration with the approved facts and 7-day return window.**

```ts
business: {
  legalName: "LEANGEL VONIX INC",
  tradingName: "Gathertable",
  domain: "gathertable.store",
  publicLocation: "Salt Lake City, Utah, United States",
  legalDetails: {
    entityType: "Corporation",
    jurisdiction: "Colorado",
    entityId: "2607071085598B",
    legalAddress: "909 Nocturne Dr, Salt Lake City, UT 84116",
  },
},
contact: { supportEmail: "support@gathertable.store", phone: "654-654-9889" },
commerce: {
  currency: "USD",
  checkoutAvailable: true,
  conventionalPaymentAvailable: true,
  plannedPaymentMethods: ["visa", "mastercard", "american-express", "paypal", "apple-pay"],
},
returns: {
  windowDays: 7,
  acceptedCondition: "Unopened and in original packaging",
  method: "Shipped back to our fulfillment center",
  returnShippingResponsibility: "customer",
  restockingFee: null,
  exchangesAccepted: false,
  refundBusinessDays: { min: 5, max: 10 },
},
```

- [ ] **Step 4: Typecheck the configuration contract.**

Run: `npm run typecheck`

Expected: PASS with no changes required in fixtures that omit optional disclosure fields.

### Task 3: Render and style the footer trust band

**Files:**
- Modify: `src/components/footer.tsx`
- Modify: `src/app/globals.css`

- [ ] **Step 1: Define the real logo components next to the footer.**

```tsx
import { CreditCard } from "@phosphor-icons/react/dist/ssr";
import { FaCcAmex, FaCcApplePay, FaCcMastercard, FaCcPaypal, FaCcVisa } from "react-icons/fa";
import type { IconType } from "react-icons";
import { launchConfig } from "@/config/launch";

const paymentIcons: Record<NonNullable<typeof launchConfig.commerce.plannedPaymentMethods>[number], { label: string; Icon: IconType }> = {
  visa: { label: "Visa", Icon: FaCcVisa },
  mastercard: { label: "Mastercard", Icon: FaCcMastercard },
  "american-express": { label: "American Express", Icon: FaCcAmex },
  paypal: { label: "PayPal", Icon: FaCcPaypal },
  "apple-pay": { label: "Apple Pay", Icon: FaCcApplePay },
};
```

- [ ] **Step 2: Insert the trust band after `.footer-links` and before `.footer-bottom`.**

```tsx
const legalDetails = launchConfig.business.legalDetails;
const methods = launchConfig.commerce.plannedPaymentMethods ?? [];

{(methods.length > 0 || legalDetails) && (
  <section className="footer-trust" aria-label="Payment and business information">
    {methods.length > 0 && (
      <div className="footer-payment">
        <div className="footer-trust-heading"><CreditCard aria-hidden="true" /><h3>Payment options</h3></div>
        <p>Payment options coming soon.</p>
        <div className="payment-brands">
          {methods.map((method) => {
            const { Icon, label } = paymentIcons[method];
            return <span className="payment-brand" key={method}><Icon aria-label={label} /></span>;
          })}
        </div>
      </div>
    )}
    {legalDetails && (
      <div className="footer-legal-details">
        <h3>{launchConfig.business.legalName}</h3>
        <p>{legalDetails.entityType} / {legalDetails.jurisdiction}</p>
        <p>Entity ID: {legalDetails.entityId}</p>
        <address>{legalDetails.legalAddress}<br />{launchConfig.contact.phone}</address>
      </div>
    )}
  </section>
)}
```

- [ ] **Step 3: Add responsive styles that reuse the footer's existing colors and dividers.**

```css
.footer-trust{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);gap:clamp(36px,6vw,96px);padding:34px 0;border-top:1px solid rgba(255,255,255,.15)}
.footer-trust h3{margin:0;font:600 20px var(--display)}
.footer-trust p,.footer-trust address{margin:7px 0 0;color:rgba(255,255,255,.65);font-size:12px;font-style:normal}
.footer-trust-heading{display:flex;align-items:center;gap:10px}.footer-trust-heading svg{width:21px;height:21px;color:var(--saffron)}
.payment-brands{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin-top:18px}.payment-brand{min-height:52px;border:1px solid rgba(255,255,255,.22);display:grid;place-items:center;color:white}.payment-brand svg{width:42px;height:28px}
.footer-legal-details{text-align:right}.footer-legal-details h3{color:white}.footer-legal-details address{line-height:1.7}
@media(max-width:760px){.footer-trust{grid-template-columns:1fr;gap:30px}.payment-brands{grid-template-columns:repeat(3,minmax(0,1fr))}.footer-legal-details{text-align:left}}
```

- [ ] **Step 4: Re-run the focused tests and confirm they pass.**

Run: `npm test -- tests/storefront-truthfulness.test.tsx tests/merchant-trust-pages.test.tsx`

Expected: PASS; the header emits `7-day returns`, and the footer exposes all five accessible brand icons, future-facing payment copy, the legal entity, Colorado jurisdiction, ID, address, and phone.

- [ ] **Step 5: Commit the feature.**

```bash
git add package.json package-lock.json src/lib/launch-readiness.ts src/config/launch.ts src/components/footer.tsx src/app/globals.css tests/storefront-truthfulness.test.tsx tests/merchant-trust-pages.test.tsx
git commit -m "feat: add footer trust band"
```

### Task 4: Visual and production verification

**Files:**
- Modify: none unless visual verification identifies a concrete layout defect.

- [ ] **Step 1: Render desktop and mobile footer screenshots after accepting the cookie banner.**

Run: `npm run dev -- --port 3047`

Capture `/` at 1440px and 390px widths; scroll to the footer and verify that desktop uses two columns, mobile stacks payment before legal details, brand icons retain their aspect ratios, and text remains readable against the forest background.

- [ ] **Step 2: Run the full release gate.**

Run: `npm run verify`

Expected: exit code 0 for all tests, lint, TypeScript, catalog integrity, production build, public-route scan, internal-link scan, and safeguards.

- [ ] **Step 3: Commit any visual-only correction discovered in Step 1.**

```bash
git add src/components/footer.tsx src/app/globals.css tests/merchant-trust-pages.test.tsx
git commit -m "fix: refine footer trust band layout"
```

Run this step only when Step 1 produced a concrete correction; otherwise leave the Task 3 feature commit as the final implementation commit.
