"use client";
import Link from "next/link";
import { LockKey, ShoppingBag } from "@phosphor-icons/react";
import { launchConfig } from "@/config/launch";
import { getStoreOperations } from "@/lib/store-operations";
import { useStore } from "./store-provider";

export function CheckoutForm(){const {lines,hydrated}=useStore();const operations=getStoreOperations(launchConfig);
  if(!hydrated)return <section className="checkout-state checkout-restoring" role="status"><p className="eyebrow">Checkout</p><h1>Restoring your cart…</h1></section>;
  if(!lines.length)return <section className="checkout-state checkout-empty"><ShoppingBag aria-hidden="true"/><p className="eyebrow">Checkout</p><h1>Your cart is empty.</h1><p>Add an accessory before continuing to checkout.</p><Link href="/shop/" className="button dark">Browse accessories</Link></section>;
  return <section className="checkout-state checkout-unavailable"><LockKey aria-hidden="true"/><p className="eyebrow">Checkout</p><h1>{operations.checkout}</h1><p>Your cart will remain saved in this browser while online purchasing is unavailable.</p><Link href="/shop/" className="button dark">Continue shopping</Link></section>;
}
