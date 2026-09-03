"use client";

import Image from "next/image";
import Link from "next/link";
import { ShoppingBag } from "@phosphor-icons/react";
import { formatMoney } from "@/lib/catalog";
import { calculateShippingCents } from "@/lib/shipping";
import { launchConfig } from "@/config/launch";
import { useStore } from "./store-provider";

export function CheckoutForm() {
  const { lines, subtotal, hydrated } = useStore();
  const shipping = calculateShippingCents(subtotal, launchConfig.shipping);
  const total = subtotal + shipping;

  if (!hydrated) {
    return (
      <section className="checkout-state checkout-restoring" role="status">
        <p className="eyebrow">Checkout</p>
        <h1>Restoring your cart...</h1>
      </section>
    );
  }

  if (!lines.length) {
    return (
      <section className="checkout-state checkout-empty">
        <ShoppingBag aria-hidden="true" />
        <p className="eyebrow">Checkout</p>
        <h1>Your cart is empty</h1>
        <p>Add an accessory before continuing to checkout.</p>
        <Link href="/shop/" className="button dark">Browse accessories</Link>
      </section>
    );
  }

  return (
    <section className="checkout-page">
      <p className="eyebrow">Checkout</p>
      <h1>Payment options coming soon</h1>
      <p className="checkout-unavailable-copy">Your cart is saved. We are preparing a new payment gateway and will reopen checkout shortly.</p>

      <div className="checkout-form">
        <aside className="checkout-summary" aria-label="Order summary">
          <h2>Order summary</h2>
          {lines.map((line) => (
            <div className="checkout-line" key={`${line.productId}-${line.variantId}`}>
              <Image src={line.image} alt="" width={64} height={64} />
              <div>
                <p>{line.title}</p>
                <p className="variant">{line.variant} &times; {line.quantity}</p>
              </div>
              <strong>{formatMoney(line.price * line.quantity)}</strong>
            </div>
          ))}
          <div className="checkout-totals">
            <div><span>Subtotal</span><strong>{formatMoney(subtotal)}</strong></div>
            <div><span>Shipping</span><strong>{formatMoney(shipping)}</strong></div>
            <div className="total"><span>Total</span><strong>{formatMoney(total)}</strong></div>
          </div>
          <p className="checkout-tax-note">Payment options will be available here soon. No payment has been taken.</p>
        </aside>
      </div>
    </section>
  );
}
