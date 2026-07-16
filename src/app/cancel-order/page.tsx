"use client";

import { useState } from "react";

export default function CancelOrderPage() {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitted(false);
    setLoading(true);

    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/orders/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber: form.get("orderNumber"), email: form.get("email") }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(typeof data.error === "string" ? data.error : "We couldn’t submit that request. Please try again.");
        return;
      }
      setSubmitted(true);
    } catch {
      setError("We couldn’t submit that request. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return <section className="form-page order-help-page">
    <div><p className="eyebrow">Customer care</p><h1>Request a cancellation</h1><p>Enter the order number and email address used at checkout. Customer care will review your request.</p></div>
    <div>
      <form onSubmit={handleSubmit}>
        <label htmlFor="cancel-order-number">Order number<input id="cancel-order-number" name="orderNumber" required /></label>
        <label htmlFor="cancel-email">Email<input id="cancel-email" name="email" type="email" required /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="button dark" disabled={loading}>{loading ? "Submitting request" : "Request cancellation"}</button>
      </form>
      <section className="order-help-result" aria-live="polite">
        {submitted && <><p className="eyebrow">Cancellation request</p><h2>Request received.</h2><p>Customer care will confirm by email whether the order can be cancelled. A request does not cancel or refund an order automatically.</p></>}
      </section>
    </div>
  </section>;
}
