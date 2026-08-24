"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { Spinner } from "@phosphor-icons/react";
import { launchConfig } from "@/config/launch";

export default function ContactPage() {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = useCallback(async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    const form = new FormData(e.currentTarget);
    const body = {
      name: form.get("name") as string,
      email: form.get("email") as string,
      topic: form.get("topic") as string,
      message: form.get("message") as string,
    };

    const res = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setLoading(false);

    if (!res.ok) {
      const data = await res.json();
      setError(typeof data.error === "string" ? data.error : "Message could not be sent. Please try again.");
      return;
    }

    setSubmitted(true);
  }, []);

  if (submitted) {
    return (
      <section className="form-page">
        <div>
          <p className="eyebrow">Customer care</p>
          <h1>Message received.</h1>
          <p>We&apos;ll get back to you as soon as possible.</p>
        </div>
        <nav aria-label="Customer help">
          <Link href="/faq/" className="button dark">Read frequently asked questions</Link>
          <Link href="/policies/shipping/" className="text-link">View shipping information</Link>
          <Link href="/policies/returns/" className="text-link">View returns information</Link>
        </nav>
      </section>
    );
  }

  return (
    <section className="form-page">
      <p className="eyebrow">Customer care</p>
      <h1>Get in touch</h1>
      <p>Send us a message and we&apos;ll reply by email.</p>
      <p>Prefer email? <a href={`mailto:${launchConfig.contact.supportEmail}`}>{launchConfig.contact.supportEmail}</a></p>

      <form onSubmit={handleSubmit} className="contact-form">
        <div className="field-row">
          <label>
            <span>Name</span>
            <input name="name" required minLength={1} />
          </label>
          <label>
            <span>Email</span>
            <input name="email" type="email" required />
          </label>
        </div>

        <label>
          <span>Topic</span>
          <select name="topic" required>
            <option value="">Select a topic</option>
            <option value="Order question">Order question</option>
            <option value="Product inquiry">Product inquiry</option>
            <option value="Shipping question">Shipping question</option>
            <option value="Returns & exchanges">Returns & exchanges</option>
            <option value="Other">Other</option>
          </select>
        </label>

        <label>
          <span>Message</span>
          <textarea name="message" required minLength={10} rows={5} />
        </label>

        {error && <p className="form-error" role="alert">{error}</p>}

        <button type="submit" className="button dark" disabled={loading}>
          {loading ? <Spinner className="spin" aria-label="Sending" /> : "Send message"}
        </button>
      </form>

      <nav aria-label="Customer help">
        <Link href="/faq/" className="text-link">Read frequently asked questions</Link>
        <Link href="/policies/shipping/" className="text-link">View shipping information</Link>
        <Link href="/policies/returns/" className="text-link">View returns information</Link>
      </nav>
    </section>
  );
}
