"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthForm } from "@/components/auth-form";

type AccountUser = { id: string; email: string; firstName: string; lastName: string };

export default function AccountPage() {
  const router = useRouter();
  const [user, setUser] = useState<AccountUser | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data) => { setUser(data.user ?? null); setLoaded(true); })
      .catch(() => setLoaded(true));
  }, []);

  const handleLogout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    router.refresh();
  }, [router]);

  if (!loaded) return <section className="auth-page"><AuthForm /></section>;

  if (user) {
    return (
      <section className="account-dashboard">
        <p className="eyebrow">Account</p>
        <h1>Welcome back, {user.firstName}</h1>
        <p className="account-email">{user.email}</p>
        <nav className="account-nav">
          <Link href="/orders/" className="button dark">Order history</Link>
          <button type="button" className="button" onClick={handleLogout}>Sign out</button>
        </nav>
      </section>
    );
  }

  return <section className="auth-page"><AuthForm onAuthenticated={setUser} /></section>;
}
