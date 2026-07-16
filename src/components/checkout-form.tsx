"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { ShoppingBag, Spinner } from "@phosphor-icons/react";
import { formatMoney } from "@/lib/catalog";
import { calculateShippingCents } from "@/lib/shipping";
import { launchConfig } from "@/config/launch";
import { useStore } from "./store-provider";

export function CheckoutForm() {
  const router = useRouter();
  const { lines, subtotal, clear, hydrated } = useStore();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const shipping = calculateShippingCents(subtotal, launchConfig.shipping);

  const handleSubmit = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      setError("");
      setLoading(true);

      const form = new FormData(e.currentTarget);
      const body = {
        email: form.get("email") as string,
        firstName: form.get("firstName") as string,
        lastName: form.get("lastName") as string,
        address: form.get("address") as string,
        city: form.get("city") as string,
        state: form.get("state") as string,
        zip: form.get("zip") as string,
        subtotalCents: subtotal,
        card: {
          name: form.get("cardName") as string,
          number: form.get("cardNumber") as string,
          expMonth: Number(form.get("expMonth")),
          expYear: Number(form.get("expYear")),
          cvc: form.get("cvc") as string,
        },
        lines: lines.map((l) => ({
          productId: l.productId,
          variantId: l.variantId,
          title: l.title,
          variant: l.variant,
          priceCents: l.price,
          quantity: l.quantity,
          image: l.image,
        })),
      };

      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      setLoading(false);

      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "The order could not be completed.");
        return;
      }

      clear();
      setSuccess(true);
      if (data.viewerCanAccessOrder && data.order?.orderNumber) {
        router.push(`/order/${data.order.orderNumber}/`);
      } else {
        router.push("/order/received/");
      }
    },
    [lines, subtotal, clear, router],
  );

  if (!hydrated) {
    return (
      <section className="checkout-state checkout-restoring" role="status">
        <p className="eyebrow">Checkout</p>
        <h1>Restoring your cart…</h1>
      </section>
    );
  }

  if (!lines.length && !success) {
    return (
      <section className="checkout-state checkout-empty">
        <ShoppingBag aria-hidden="true" />
        <p className="eyebrow">Checkout</p>
        <h1>Your cart is empty.</h1>
        <p>Add an accessory before continuing to checkout.</p>
        <Link href="/shop/" className="button dark">Browse accessories</Link>
      </section>
    );
  }

  const total = subtotal + shipping;

  return (
    <section className="checkout-page">
      <p className="eyebrow">Checkout</p>
      <h1>Complete your order</h1>

      <form onSubmit={handleSubmit} className="checkout-form">
        <fieldset>
          <legend>Contact</legend>
          <label><span>Email</span><input name="email" type="email" required /></label>
        </fieldset>

        <fieldset>
          <legend>Shipping address</legend>
          <div className="field-row">
            <label><span>First name</span><input name="firstName" required minLength={1} /></label>
            <label><span>Last name</span><input name="lastName" required minLength={1} /></label>
          </div>
          <label><span>Address</span><input name="address" required minLength={3} /></label>
          <div className="field-row">
            <label><span>City</span><input name="city" required minLength={2} /></label>
            <label><span>State</span><input name="state" required minLength={2} maxLength={2} placeholder="CA" /></label>
            <label><span>ZIP</span><input name="zip" required pattern="\d{5}(-\d{4})?" placeholder="12345" /></label>
          </div>
        </fieldset>

        <fieldset>
          <legend>Payment</legend>
          <label><span>Name on card</span><input name="cardName" required minLength={1} /></label>
          <label><span>Card number</span><input name="cardNumber" required pattern="[\d ]{12,23}" placeholder="4111 1111 1111 1111" /></label>
          <div className="field-row">
            <label><span>Month</span><input name="expMonth" type="number" min={1} max={12} required placeholder="12" /></label>
            <label><span>Year</span><input name="expYear" type="number" min={2026} max={2100} required placeholder="2027" /></label>
            <label><span>CVC</span><input name="cvc" required pattern="\d{3,4}" placeholder="123" /></label>
          </div>
        </fieldset>

        <div className="checkout-summary">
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
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}

        <button type="submit" className="button dark" disabled={loading}>
          {loading ? <Spinner className="spin" aria-label="Processing" /> : "Place order"}
        </button>
      </form>
    </section>
  );
}
