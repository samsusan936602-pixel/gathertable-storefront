import Link from "next/link";

export default function ContactPage() {
  return (
    <section className="form-page">
      <div>
        <p className="eyebrow">Customer care</p>
        <h1>Customer support is currently unavailable.</h1>
        <p>Helpful information about ordering, shipping, and returns is available throughout the store.</p>
      </div>
      <nav aria-label="Customer help">
        <Link href="/faq/" className="button dark">Read frequently asked questions</Link>
        <Link href="/policies/shipping/" className="text-link">View shipping information</Link>
        <Link href="/policies/returns/" className="text-link">View returns information</Link>
      </nav>
    </section>
  );
}
