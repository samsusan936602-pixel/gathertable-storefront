"use client";

import Image from "next/image";
import { useState } from "react";
import { Check, Minus, Plus } from "@phosphor-icons/react";
import type { ConsumerProduct } from "@/types/catalog";
import { formatMoney } from "@/lib/catalog";
import { launchConfig } from "@/config/launch";
import { getStoreOperations } from "@/lib/store-operations";
import { getDefaultSelection, resolveVariant } from "@/lib/product-variants";
import { ProductOptions } from "./product-options";
import { useStore } from "./store-provider";

export function ProductDetail({ product }: { product: ConsumerProduct }) {
  const [active, setActive] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [selection, setSelection] = useState(() => getDefaultSelection(product));
  const { add } = useStore();
  const operations = getStoreOperations(launchConfig);
  const variant = resolveVariant(product, selection);
  const image = variant?.image ?? product.images[active];
  const price = variant?.price ?? product.price;
  const summary = product.options.map((option) => selection[option.name]).filter(Boolean).join(" / ") || "Item";
  const hasSpecs = Object.keys(product.specs).length > 0;

  return <section className="product-detail">
    <div className="gallery">
      <div className="thumbs">{product.images.map((item, index) => <button key={item} aria-label={`View ${product.title} image ${index + 1}`} aria-pressed={active === index} className={active === index ? "active" : ""} onClick={() => setActive(index)}><Image src={item} alt="" width={120} height={120} loading={index === 0 ? "eager" : "lazy"}/></button>)}</div>
      <div className="main-image"><Image src={image} alt={product.title} width={900} height={900} loading="eager" fetchPriority="high"/></div>
    </div>
    <div className="product-info">
      <p className="eyebrow">{product.category.replaceAll("-", " ")}</p>
      <h1>{product.title}</h1>
      <p className="sku">SKU {variant?.sku ?? product.sku}</p>
      <strong className="price" aria-live="polite">{formatMoney(price)}</strong>
      <p className="description">{product.description}</p>
      {product.options.length > 0 && (
        <ProductOptions product={product} selection={selection} onChange={setSelection}/>
      )}
      <div className="purchase-row">
        {variant && <div className="quantity large"><button onClick={() => setQuantity(Math.max(1, quantity - 1))} aria-label="Decrease quantity"><Minus/></button><span>{quantity}</span><button onClick={() => setQuantity(quantity + 1)} aria-label="Increase quantity"><Plus/></button></div>}
        <button className="button dark grow" disabled={!variant} onClick={() => variant && add({ productId: product.id, variantId: variant.id, title: product.title, variant: summary, price: variant.price, quantity, image: variant.image ?? product.images[0] })}>{variant ? `Add to bag · ${formatMoney(price * quantity)}` : "Online ordering is currently unavailable"}</button>
      </div>
      {(launchConfig.shipping.processingBusinessDays || launchConfig.shipping.deliveryBusinessDays || launchConfig.returns.windowDays) && <div className="product-promises">
        {launchConfig.shipping.processingBusinessDays && <p><Check/> {operations.processing}</p>}
        {launchConfig.shipping.deliveryBusinessDays && <p><Check/> {operations.delivery}</p>}
        {launchConfig.returns.windowDays && <p><Check/> {operations.returns}</p>}
      </div>}
      {hasSpecs && <details open><summary>Details &amp; dimensions</summary>{Object.entries(product.specs).map(([key, value]) => <p key={key}><span>{key}</span><strong>{value}</strong></p>)}</details>}
      {product.materials.length > 0 && <details><summary>Materials</summary><p>{product.materials.join(", ")}</p></details>}
    </div>
  </section>;
}
