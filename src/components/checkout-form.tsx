"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ShoppingBag, Spinner } from "@phosphor-icons/react";
import { loadStripe } from "@stripe/stripe-js";
import { formatMoney } from "@/lib/catalog";
import { calculateShippingCents } from "@/lib/shipping";
import { launchConfig } from "@/config/launch";
import { useStore } from "./store-provider";

export function CheckoutForm() {
  const { lines, subtotal, hydrated } = useStore();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const shipping = calculateShippingCents(subtotal, launchConfig.shipping);
  const total = subtotal + shipping;
  const checkoutLines = useMemo(() => lines.map((line) => ({
    productId: line.productId,
    variantId: line.variantId,
    quantity: line.quantity,
  })), [lines]);

  useEffect(() => {
    if (!hydrated || !lines.length) return;
    let active = true;
    let checkout: { mount: (selector: string) => void; destroy: () => void } | null = null;

    async function mountCheckout() {
      setError("");
      setLoading(true);
      try {
        const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
        const stripe = publishableKey ? await loadStripe(publishableKey) : null;
        if (!stripe) throw new Error("Stripe publishable key is not configured.");

        const response = await fetch("/api/checkout/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lines: checkoutLines }),
        });
        const data = await response.json();
        if (!response.ok || typeof data.clientSecret !== "string") {
          throw new Error(typeof data.error === "string" ? data.error : "Stripe checkout could not be loaded.");
        }

        checkout = await stripe.createEmbeddedCheckoutPage({ clientSecret: data.clientSecret });
        if (!active) {
          checkout.destroy();
          return;
        }
        checkout.mount("#stripe-embedded-checkout");
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Stripe checkout could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void mountCheckout();
    return () => {
      active = false;
      checkout?.destroy();
    };
  }, [checkoutLines, hydrated, lines.length]);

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
      <h1>Complete your order</h1>

      <div className="checkout-form">
        <div className="stripe-checkout-panel">
          {loading && <p className="stripe-loading" role="status"><Spinner className="spin" aria-hidden="true" /> Loading secure payment...</p>}
          <div id="stripe-embedded-checkout" aria-label="Stripe secure payment form" />
          {error && <p className="form-error" role="alert">{error}</p>}
        </div>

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
          <p className="checkout-tax-note">Estimated tax and payment details are collected securely by Stripe.</p>
        </aside>
      </div>
    </section>
  );
}
