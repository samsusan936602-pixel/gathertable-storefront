import { Suspense } from "react";
import { products } from "@/lib/products";
import { ShopBrowser } from "@/components/shop-browser";

export default function ShopPage() {
  return <><section className="page-hero"><p className="eyebrow">The full collection</p><h1>Gear for gathering.</h1><p>Useful, tactile pieces that make every setup smoother and every table more inviting.</p></section><Suspense><ShopBrowser products={products}/></Suspense></>;
}
