"use client";

import { useState } from "react";

type OrderStatus = { orderNumber: string; status: string; shippingMethod: string };

function formatLabel(value: string) {
  return value.replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function TrackOrderPage() {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [order, setOrder] = useState<OrderStatus | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setOrder(null);
    setLoading(true);

    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/orders/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber: form.get("orderNumber"), email: form.get("email") }),
      });
      const data = await response.json();
      if (!response.ok || !data.order) {
        setError(typeof data.error === "string" ? data.error : "We couldn’t check that order. Please try again.");
        return;
      }
      setOrder(data.order);
    } catch {
      setError("We couldn’t check that order. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return <section className="form-page order-help-page">
    <div><p className="eyebrow">Customer care</p><h1>Track your order</h1><p>Enter the order number and email address used at checkout to see its current status.</p></div>
    <div>
      <form onSubmit={handleSubmit}>
        <label htmlFor="track-order-number">Order number<input id="track-order-number" name="orderNumber" required /></label>
        <label htmlFor="track-email">Email<input id="track-email" name="email" type="email" required /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="button dark" disabled={loading}>{loading ? "Checking order" : "Check order"}</button>
      </form>
      <section className="order-help-result" aria-live="polite">
        {order && <><p className="eyebrow">Order update</p><h2>Order status: {formatLabel(order.status)}</h2><p>Shipping method: {formatLabel(order.shippingMethod)}</p><p>Carrier tracking is not available yet. We will email you when shipment details are available.</p></>}
      </section>
    </div>
  </section>;
}
