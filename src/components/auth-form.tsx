"use client";

import Link from "next/link";
import { UserCircle } from "@phosphor-icons/react";

export function AuthForm() {
  return (
    <div className="auth-success">
      <UserCircle aria-hidden="true" />
      <h1>Account access is currently unavailable.</h1>
      <p>You can continue browsing the full collection and keep items in your cart.</p>
      <Link href="/shop/" className="button dark">Continue shopping</Link>
    </div>
  );
}
