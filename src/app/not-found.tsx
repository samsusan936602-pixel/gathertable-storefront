import Link from "next/link";

export default function NotFound() {
  return (
    <section className="not-found-page">
      <p className="eyebrow">404</p>
      <h1>Page not found.</h1>
      <p>This page may have been moved or removed.</p>
      <nav>
        <Link href="/" className="button dark">Go home</Link>
        <Link href="/shop/" className="text-link">Browse accessories</Link>
      </nav>
    </section>
  );
}
