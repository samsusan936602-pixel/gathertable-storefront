import { CreditCard } from "@phosphor-icons/react/dist/ssr";
import { FaCcAmex, FaCcApplePay, FaCcMastercard, FaCcPaypal, FaCcVisa } from "react-icons/fa";
import Link from "next/link";
import { launchConfig } from "@/config/launch";
import type { PlannedPaymentMethod } from "@/lib/launch-readiness";

const paymentBrandIcons: Record<PlannedPaymentMethod, { label: string; Icon: typeof FaCcVisa }> = {
  visa: { label: "Visa", Icon: FaCcVisa },
  mastercard: { label: "Mastercard", Icon: FaCcMastercard },
  "american-express": { label: "American Express", Icon: FaCcAmex },
  paypal: { label: "PayPal", Icon: FaCcPaypal },
  "apple-pay": { label: "Apple Pay", Icon: FaCcApplePay },
};

export function Footer() {
  const email = launchConfig.contact.supportEmail;
  const { legalDetails } = launchConfig.business;
  const paymentMethods = launchConfig.commerce.plannedPaymentMethods ?? [];
  const hasPaymentMethods = paymentMethods.length > 0;
  const hasLegalDetails = Boolean(legalDetails);
  const paymentDisclosure = launchConfig.commerce.conventionalPaymentAvailable ? "Additional payment options coming soon." : "Payment options coming soon.";
  const trustBandLayout = hasPaymentMethods && hasLegalDetails ? "footer-trust--split" : "footer-trust--single";

  return <footer className="footer">
    <div className="footer-intro"><p className="eyebrow">A community at the table</p><h2>Make more room for play.</h2><p>Thoughtful accessories for every roll, draw, turn, and story.</p>{email && <a href={`mailto:${email}`}>{email}</a>}</div>
    <div className="footer-links">
      <div><h3>Store</h3><Link href="/shop/">Shop all</Link><Link href="/shop/?category=dice-accessories">Dice</Link><Link href="/shop/?category=card-game-tools">Cards</Link><Link href="/shop/?category=game-night">Organize</Link><Link href="/about/">Our story</Link></div>
      <div><h3>Customer care</h3><Link href="/contact/">Contact</Link><Link href="/faq/">FAQ</Link><Link href="/orders/">My orders</Link><Link href="/track-order/">Track order</Link><Link href="/cancel-order/">Cancel order</Link><Link href="/policies/shipping/">Shipping</Link><Link href="/policies/returns/">Returns &amp; refunds</Link></div>
      <div><h3>Legal</h3><Link href="/policies/privacy/">Privacy</Link><Link href="/policies/terms/">Terms</Link><Link href="/policies/cookies/">Cookie notice</Link></div>
      <div><h3>Access and choices</h3><Link href="/policies/accessibility/">Accessibility</Link><Link href="/privacy-choices/">Your privacy choices</Link></div>
    </div>
    {(hasPaymentMethods || hasLegalDetails) && <section className={`footer-trust ${trustBandLayout}`} aria-label="Payment options and business information">
      {hasPaymentMethods && <div className="footer-payment-options"><h3><CreditCard aria-hidden="true" />Payment options</h3><p>{paymentDisclosure}</p><div className="payment-logo-grid">{paymentMethods.map((method) => { const { label, Icon } = paymentBrandIcons[method]; return <div className="payment-logo-tile" key={method}><Icon role="img" aria-label={label} /></div>; })}</div></div>}
      {hasLegalDetails && legalDetails && <div className="footer-business-details"><strong>{launchConfig.business.legalName}</strong><p>{legalDetails.entityType} / {legalDetails.jurisdiction}</p><p>Entity ID: {legalDetails.entityId}</p><address>{legalDetails.legalAddress}</address>{launchConfig.contact.phone && <a href={`tel:${launchConfig.contact.phone}`}>{launchConfig.contact.phone}</a>}</div>}
    </section>}
    <div className="footer-bottom"><strong>{launchConfig.business.tradingName.toUpperCase()}</strong><span>© 2026 {launchConfig.business.tradingName}. All rights reserved.</span>{launchConfig.business.publicLocation && <span>{launchConfig.business.publicLocation}</span>}</div>
  </footer>;
}
