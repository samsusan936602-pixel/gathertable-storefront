"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { Minus, Plus, ShoppingBag, X } from "@phosphor-icons/react";
import { formatMoney } from "@/lib/catalog";
import { useStore } from "./store-provider";
import { launchConfig } from "@/config/launch";
import { getStoreOperations } from "@/lib/store-operations";
import { acquireModalIsolation } from "@/lib/modal-isolation";

export function CartDrawer() {
  const { lines, subtotal, cartOpen, setCartOpen, setQuantity, remove } = useStore();
  const operations = getStoreOperations(launchConfig);
  const threshold = launchConfig.shipping.freeShippingThreshold;
  const shellRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (cartOpen) {
      previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      closeRef.current?.focus();
    } else if (wasOpen.current) {
      previousFocus.current?.focus();
    }
    wasOpen.current = cartOpen;
  }, [cartOpen]);

  useEffect(() => {
    const shell = shellRef.current;
    if (!cartOpen || !shell) return;
    const outside = new Set<HTMLElement>();
    let branch: HTMLElement = shell;
    let parent = branch.parentElement;
    while (parent) {
      for (const sibling of Array.from(parent.children)) {
        if (sibling instanceof HTMLElement && sibling !== branch) outside.add(sibling);
      }
      if (parent === document.body) break;
      branch = parent;
      parent = parent.parentElement;
    }
    return acquireModalIsolation(outside);
  }, [cartOpen]);

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (!cartOpen) return;
    if (event.key === "Escape") {
      event.preventDefault();
      setCartOpen(false);
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = Array.from(drawerRef.current?.querySelectorAll<HTMLElement>(
      'a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])',
    ) ?? []).filter((element) => !element.matches(":disabled") && !element.hidden);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return <div ref={shellRef} className={cartOpen ? "drawer-shell open" : "drawer-shell"} aria-hidden={!cartOpen}>
    <button className="drawer-backdrop" onClick={() => setCartOpen(false)} aria-label="Close cart" aria-hidden="true" tabIndex={-1}/>
    <aside ref={drawerRef} className="cart-drawer" role="dialog" aria-modal={cartOpen ? true : undefined} aria-label="Shopping cart" inert={!cartOpen ? true : undefined} onKeyDown={handleKeyDown}>
      <div className="drawer-head"><div><p className="eyebrow">Your bag</p><h2>Ready for game night</h2></div><button ref={closeRef} className="icon-button" aria-label="Close shopping cart" onClick={() => setCartOpen(false)}><X/></button></div>
      {lines.length === 0 ? <div className="empty-cart"><ShoppingBag size={38}/><h3>Your table is waiting.</h3><p>Add something thoughtful for the next session.</p><Link href="/shop/" className="button dark" onClick={() => setCartOpen(false)}>Explore gear</Link></div> : <>
        <div className="cart-lines">{lines.map((line) => <div className="cart-line" key={`${line.productId}-${line.variantId}`}>
          <Image src={line.image} alt="" width={92} height={92}/><div><h3>{line.title}</h3><p>{line.variant}</p><strong>{formatMoney(line.price)}</strong><div className="quantity"><button aria-label={`Decrease ${line.title} quantity`} onClick={() => setQuantity(line.productId,line.variantId,line.quantity-1)}><Minus/></button><span>{line.quantity}</span><button aria-label={`Increase ${line.title} quantity`} onClick={() => setQuantity(line.productId,line.variantId,line.quantity+1)}><Plus/></button></div><button className="text-button" onClick={() => remove(line.productId,line.variantId)}>Remove</button></div>
        </div>)}</div>
        <div className="drawer-summary"><div><span>Subtotal</span><strong>{formatMoney(subtotal)}</strong></div>{threshold!==null&&<><div className="shipping-progress"><i style={{width:`${Math.min(100,subtotal/(threshold*100)*100)}%`}}/></div><p>{subtotal>=threshold*100?"Your order qualifies for free shipping.":`${formatMoney(threshold*100-subtotal)} away from free shipping.`}</p></>}<Link href="/checkout/" className="button saffron" onClick={() => setCartOpen(false)}>View checkout status</Link><p className="demo-note">{operations.checkout}</p></div>
      </>}
    </aside>
  </div>;
}
