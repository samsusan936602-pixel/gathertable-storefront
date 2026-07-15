import Link from "next/link";
import { launchConfig } from "@/config/launch";

export function Footer(){const email=launchConfig.contact.supportEmail;return <footer className="footer">
  <div className="footer-intro"><p className="eyebrow">A community at the table</p><h2>Make more room for play.</h2><p>Thoughtful accessories for every roll, draw, turn, and story.</p>{email&&<a href={`mailto:${email}`}>{email}</a>}</div>
  <div className="footer-links">
    <div><h3>Store</h3><Link href="/shop/">Shop</Link><Link href="/about/">About</Link></div>
    <div><h3>Customer care</h3><Link href="/contact/">Contact</Link><Link href="/faq/">FAQ</Link><Link href="/policies/shipping/">Shipping</Link><Link href="/policies/returns/">Returns &amp; refunds</Link></div>
    <div><h3>Legal</h3><Link href="/policies/privacy/">Privacy</Link><Link href="/policies/terms/">Terms</Link><Link href="/policies/cookies/">Cookie notice</Link></div>
    <div><h3>Access and choices</h3><Link href="/policies/accessibility/">Accessibility</Link><Link href="/privacy-choices/">Your privacy choices</Link></div>
  </div>
  <div className="footer-bottom"><strong>{launchConfig.business.tradingName.toUpperCase()}</strong><span>© 2026 {launchConfig.business.tradingName}. All rights reserved.</span>{launchConfig.business.publicLocation && <span>{launchConfig.business.publicLocation}</span>}</div>
</footer>}
