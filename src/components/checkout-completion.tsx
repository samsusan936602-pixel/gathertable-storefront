"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useStore } from "./store-provider";

export function CheckoutCompletion() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session_id");
  const { clear } = useStore();
  const [status, setStatus] = useState<"idle" | "loading" | "complete" | "error">("idle");
  const [orderNumber, setOrderNumber] = useState("");

  useEffect(() => {
    if (!sessionId) return;
    let active = true;

    async function completeOrder() {
      setStatus("loading");
      try {
        const response = await fetch(`/api/checkout/complete/?session_id=${encodeURIComponent(sessionId!)}`, { method: "POST" });
        const data = await response.json();
        if (!response.ok || !data.order?.orderNumber) throw new Error("Order confirmation is still processing.");
        if (!active) return;
        setOrderNumber(data.order.orderNumber);
        clear();
        setStatus("complete");
      } catch {
        if (active) setStatus("error");
      }
    }

    void completeOrder();
    return () => {
      active = false;
    };
  }, [clear, sessionId]);

  if (!sessionId) return null;
  if (status === "loading") return <p className="confirmation-note" role="status">Finalizing your paid order...</p>;
  if (status === "error") return <p className="form-error" role="alert">Your payment was received, but the order confirmation is still processing. Contact support with your payment receipt if this message stays here.</p>;
  if (status === "complete") {
    return (
      <p className="confirmation-note">
        Order {orderNumber} is confirmed. <Link href={`/order/${orderNumber}/`}>View order details</Link>
      </p>
    );
  }
  return null;
}
