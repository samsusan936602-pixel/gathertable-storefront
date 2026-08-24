"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { UserCircle, Spinner } from "@phosphor-icons/react";

type Mode = "login" | "register";
type AccountUser = { id: string; email: string; firstName: string; lastName: string };

export function AuthForm({ onAuthenticated }: { onAuthenticated?: (user: AccountUser) => void }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const switchMode = useCallback(() => {
    setMode((prev) => (prev === "login" ? "register" : "login"));
    setError("");
  }, []);

  const handleSubmit = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      setError("");
      setLoading(true);

      const form = new FormData(e.currentTarget);
      const body: Record<string, string> = {};
      form.forEach((value, key) => { body[key] = value as string; });

      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      setLoading(false);

      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Something went wrong.");
        return;
      }

      onAuthenticated?.(data.user);
      router.refresh();
    },
    [mode, onAuthenticated, router],
  );

  return (
    <section className="auth-form-section">
      <UserCircle aria-hidden="true" size={48} />
      <h1>{mode === "login" ? "Sign in" : "Create an account"}</h1>

      <form onSubmit={handleSubmit} className="auth-form">
        {mode === "register" && (
          <div className="field-row">
            <label>
              <span>First name</span>
              <input name="firstName" required minLength={1} />
            </label>
            <label>
              <span>Last name</span>
              <input name="lastName" required minLength={1} />
            </label>
          </div>
        )}

        <label>
          <span>Email</span>
          <input name="email" type="email" required />
        </label>

        <label>
          <span>Password</span>
          <input name="password" type="password" required minLength={mode === "register" ? 8 : 1} />
        </label>

        {error && <p className="form-error" role="alert">{error}</p>}

        <button type="submit" className="button dark" disabled={loading}>
          {loading ? <Spinner className="spin" aria-label="Submitting" /> : mode === "login" ? "Sign in" : "Create account"}
        </button>
      </form>

      <p className="auth-switch">
        {mode === "login" ? (
          <>Don&apos;t have an account? <button type="button" className="text-link" onClick={switchMode}>Create one</button></>
        ) : (
          <>Already have an account? <button type="button" className="text-link" onClick={switchMode}>Sign in</button></>
        )}
      </p>

      {mode === "login" && (
        <p className="auth-guest">
          Or <Link href="/checkout/" className="text-link">continue as a guest</Link>
        </p>
      )}
    </section>
  );
}
