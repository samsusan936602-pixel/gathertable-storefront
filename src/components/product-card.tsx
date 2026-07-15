"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Plus } from "@phosphor-icons/react";
import type { ConsumerProduct } from "@/types/catalog";
import { formatMoney } from "@/lib/catalog";
import { getDefaultVariant } from "@/lib/product-variants";
import { useStore } from "./store-provider";

export function ProductCard({ product, priority = false }: { product: ConsumerProduct; priority?: boolean }) {
  const { add } = useStore();
  const variant = getDefaultVariant(product);
  const summary = [product.materials[0], product.colors[0]].filter(Boolean).join(" · ");
  return <article className="product-card">
    <Link href={`/product/${product.slug}/`} className="product-image product-image-stage">
      <Image src={product.images[0]} alt={product.title} width={640} height={640} loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"}/>
      {product.badge && <span className="badge">{product.badge}</span>}
    </Link>
    <div className="product-meta">
      <div className="product-copy">
        <Link className="product-title" href={`/product/${product.slug}/`}><h3>{product.title}</h3></Link>
        {summary && <p className="product-summary">{summary}</p>}
      </div>
      <div className="product-card-footer">
        <strong>{formatMoney(variant?.price ?? product.price)}</strong>
        {product.options.length > 0
          ? <Link className="quick-add product-card-action" aria-label={`Choose options for ${product.title}`} href={`/product/${product.slug}/`}><ArrowRight/></Link>
          : variant
            ? <button className="quick-add product-card-action" aria-label={`Add ${product.title} to cart`} onClick={() => add({ productId: product.id, variantId: variant.id, title: product.title, variant: "Item", price: variant.price, quantity: 1, image: variant.image ?? product.images[0] })}><Plus/></button>
            : <Link className="quick-add product-card-action" aria-label={`View details for ${product.title}`} href={`/product/${product.slug}/`}><ArrowRight/></Link>}
      </div>
    </div>
  </article>;
}
