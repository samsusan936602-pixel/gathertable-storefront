"use client";

import Image from "next/image";
import Link from "next/link";
import { Minus, Plus, ShoppingBag, X } from "@phosphor-icons/react";
import { formatMoney } from "@/lib/catalog";
import { useStore } from "./store-provider";
import { launchConfig } from "@/config/launch";
import { getStoreOperations } from "@/lib/store-operations";

export function CartDrawer() {
  const { lines, subtotal, cartOpen, setCartOpen, setQuantity, remove } = useStore();
  const operations = getStoreOperations(launchConfig);
  const threshold = launchConfig.shipping.freeShippingThreshold;
  return <div className={cartOpen ? "drawer-shell open" : "drawer-shell"} aria-hidden={!cartOpen}>
    <button className="drawer-backdrop" onClick={() => setCartOpen(false)} aria-label="Close cart" />
    <aside className="cart-drawer" aria-label="Shopping cart">
      <div className="drawer-head"><div><p className="eyebrow">Your bag</p><h2>Ready for game night</h2></div><button className="icon-button" onClick={() => setCartOpen(false)}><X/></button></div>
      {lines.length === 0 ? <div className="empty-cart"><ShoppingBag size={38}/><h3>Your table is waiting.</h3><p>Add something thoughtful for the next session.</p><Link href="/shop/" className="button dark" onClick={() => setCartOpen(false)}>Explore gear</Link></div> : <>
        <div className="cart-lines">{lines.map((line) => <div className="cart-line" key={`${line.productId}-${line.variantId}`}>
          <Image src={line.image} alt="" width={92} height={92}/><div><h3>{line.title}</h3><p>{line.variant}</p><strong>{formatMoney(line.price)}</strong><div className="quantity"><button onClick={() => setQuantity(line.productId,line.variantId,line.quantity-1)}><Minus/></button><span>{line.quantity}</span><button onClick={() => setQuantity(line.productId,line.variantId,line.quantity+1)}><Plus/></button></div><button className="text-button" onClick={() => remove(line.productId,line.variantId)}>Remove</button></div>
        </div>)}</div>
        <div className="drawer-summary"><div><span>Subtotal</span><strong>{formatMoney(subtotal)}</strong></div>{threshold!==null&&<><div className="shipping-progress"><i style={{width:`${Math.min(100,subtotal/(threshold*100)*100)}%`}}/></div><p>{subtotal>=threshold*100?"Your order qualifies for free shipping.":`${formatMoney(threshold*100-subtotal)} away from free shipping.`}</p></>}<Link href="/checkout/" className="button saffron" onClick={() => setCartOpen(false)}>View checkout status</Link><p className="demo-note">{operations.checkout}</p></div>
      </>}
    </aside>
  </div>;
}
