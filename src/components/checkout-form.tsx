"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { CheckCircle, LockKey, ShoppingBag } from "@phosphor-icons/react";
import { formatMoney } from "@/lib/catalog";
import { getCheckoutTotals, validateCheckout } from "@/lib/checkout";
import { useStore } from "./store-provider";

export function CheckoutForm() {
  const { lines, subtotal, clear, hydrated } = useStore();
  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);
  const totals = getCheckoutTotals(subtotal);

  if (!hydrated) return (
    <section className="checkout-state checkout-restoring" role="status">
      <p className="eyebrow">Checkout</p>
      <h1>Restoring your cart…</h1>
    </section>
  );

  if (done) return (
    <div className="checkout-success">
      <CheckCircle aria-hidden="true" />
      <p className="eyebrow">Checkout demonstration</p>
      <h1>Demo complete.</h1>
      <p>No order was created, no payment was processed, and no inventory was reserved.</p>
      <Link href="/shop/" className="button dark">Continue shopping</Link>
    </div>
  );

  if (!lines.length) return (
    <section className="checkout-state checkout-empty">
      <ShoppingBag aria-hidden="true" />
      <p className="eyebrow">Checkout</p>
      <h1>Your cart is empty.</h1>
      <p>Add an accessory before starting the checkout demo.</p>
      <Link href="/shop/" className="button dark">Browse accessories</Link>
    </section>
  );

  function submitAddress(form: FormData) {
    const data = Object.fromEntries(form) as Record<string, string>;
    const result = validateCheckout(data as never);
    if (!result.success) {
      const fields = result.error.flatten().fieldErrors;
      setErrors(Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, value?.[0] || ""])));
      return;
    }
    setErrors({});
    setStep(2);
  }

  return <div className="checkout-layout">
    <section className="checkout-form">
      <div className="demo-alert checkout-demo-boundary">
        <LockKey aria-hidden="true" />
        <span><strong>Interactive checkout demo.</strong> This does not place an order, charge a payment method, or reserve inventory.</span>
      </div>
      <div className="checkout-steps">
        <span className={step >= 1 ? "active" : ""}>1 Contact</span>
        <span className={step >= 2 ? "active" : ""}>2 Delivery</span>
        <span className={step >= 3 ? "active" : ""}>3 Payment</span>
      </div>
      {step === 1 && <form action={submitAddress}>
        <h1>Where should we send it?</h1>
        <label>Email<input name="email" type="email" required />{errors.email && <small>{errors.email}</small>}</label>
        <div className="split">
          <label>First name<input name="firstName" required /></label>
          <label>Last name<input name="lastName" required /></label>
        </div>
        <label>Address<input name="address" required /></label>
        <div className="triple">
          <label>City<input name="city" required /></label>
          <label>State<input name="state" maxLength={2} required /></label>
          <label>ZIP<input name="zip" required /></label>
        </div>
        <button className="button dark">Continue to delivery</button>
      </form>}
      {step === 2 && <div>
        <h1>Choose delivery.</h1>
        <button className="delivery-option selected">
          <span><strong>Ground shipping</strong><small>Arrives in 4–7 business days</small></span>
          <strong>{totals.shipping ? formatMoney(totals.shipping) : "Free"}</strong>
        </button>
        <button className="delivery-option">
          <span><strong>Expedited</strong><small>Arrives in 2–3 business days</small></span>
          <strong>$18.00</strong>
        </button>
        <button className="button dark" onClick={() => setStep(3)}>Continue to payment</button>
      </div>}
      {step === 3 && <form onSubmit={(event) => { event.preventDefault(); clear(); setDone(true); }}>
        <h1>Payment details.</h1>
        <div className="demo-alert"><LockKey aria-hidden="true" /> Demo checkout — enter test-formatted values. Nothing is stored or processed.</div>
        <label>Card number<input inputMode="numeric" placeholder="4242 4242 4242 4242" pattern="[0-9 ]{15,19}" required /></label>
        <div className="split">
          <label>Expiration<input placeholder="MM / YY" required /></label>
          <label>Security code<input placeholder="CVC" required /></label>
        </div>
        <label>Name on card<input required /></label>
        <button className="button saffron">Complete checkout demo · {formatMoney(totals.total)}</button>
      </form>}
    </section>
    <aside className="order-summary">
      <h2>Your order</h2>
      {lines.map((line) => <div className="summary-line" key={`${line.productId}-${line.variantId}`}>
        <Image src={line.image} alt="" width={72} height={72} />
        <span><strong>{line.title}</strong><small>Qty {line.quantity}</small></span>
        <strong>{formatMoney(line.price * line.quantity)}</strong>
      </div>)}
      <hr />
      <p><span>Subtotal</span><strong>{formatMoney(totals.subtotal)}</strong></p>
      <p><span>Shipping</span><strong>{totals.shipping ? formatMoney(totals.shipping) : "Free"}</strong></p>
      <p className="summary-total"><span>Total</span><strong>{formatMoney(totals.total)}</strong></p>
    </aside>
  </div>;
}
