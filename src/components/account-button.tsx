"use client";

import Link from "next/link";
import { User } from "@phosphor-icons/react";
import { useEffect, useState } from "react";

type AccountUser = { id: string; email: string; firstName: string; lastName: string };

export function AccountButton() {
  const [user, setUser] = useState<AccountUser | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data) => { setUser(data.user ?? null); setLoaded(true); })
      .catch(() => setLoaded(true));
  }, []);

  if (!loaded) {
    return (
      <Link className="icon-button" href="/account/" aria-label="Account">
        <User />
      </Link>
    );
  }

  if (user) {
    return (
      <Link className="icon-button account-signed-in" href="/account/" aria-label={`Account: ${user.firstName}`}>
        <User />
        <span className="account-name">{user.firstName}</span>
      </Link>
    );
  }

  return (
    <Link className="icon-button" href="/account/" aria-label="Sign in">
      <User />
    </Link>
  );
}
