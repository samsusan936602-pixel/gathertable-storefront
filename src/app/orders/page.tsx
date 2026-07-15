"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatMoney } from "@/lib/catalog";

type OrderSummary = {
  orderNumber: string;
  status: string;
  createdAt: string;
  totalCents: number;
  currency: string;
  lines: Array<{ title: string; quantity: number }>;
};

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data) => {
        if (!data.user) { setLoaded(true); return; }
        return fetch("/api/orders").then((r) => r.json()).then((d) => { setOrders(d.orders); setLoaded(true); });
      })
      .catch(() => setLoaded(true));
  }, []);

  if (!loaded) return <section className="orders-page"><p className="eyebrow">Orders</p><h1>Loading…</h1></section>;

  if (!orders.length) {
    return (
      <section className="orders-page orders-empty">
        <p className="eyebrow">Orders</p>
        <h1>No orders yet.</h1>
        <p>When you place an order it will appear here.</p>
        <Link href="/shop/" className="button dark">Browse accessories</Link>
      </section>
    );
  }

  return (
    <section className="orders-page">
      <p className="eyebrow">Orders</p>
      <h1>Order history</h1>
      <div className="orders-list">
        {orders.map((order) => (
          <Link href={`/order/${order.orderNumber}/`} className="order-card" key={order.orderNumber}>
            <div>
              <strong>{order.orderNumber}</strong>
              <p>{new Date(order.createdAt).toLocaleDateString()}</p>
              <p className="order-items">{order.lines.map((l) => l.title).join(", ")}</p>
            </div>
            <div className="order-amount">{formatMoney(order.totalCents)}</div>
          </Link>
        ))}
      </div>
    </section>
  );
}
