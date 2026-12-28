"use client";

import { useState, type FormEvent } from "react";
import { Logo } from "@/components/ui";
import { login } from "@/lib/api";

export default function LoginPage() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    // Read the field itself: a password manager may fill it before this page's script is running.
    const password = String(new FormData(e.currentTarget as HTMLFormElement).get("password") ?? "");
    setBusy(true); setError("");
    try {
      await login(password);
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load starts clean with the new cookie
      window.location.assign("/");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <main className="login">
      <Logo />
      <p className="diff"><span className="del">Ask around, and hope somebody remembers</span>
        <span className="add">Read what this team decided, and why</span></p>
      <form method="post" onSubmit={submit}>
        <label htmlFor="password">Password</label>
        <div className="ask">
          <input id="password" name="password" type="password" required
                 autoComplete="current-password" autoFocus aria-describedby="login-error" />
          <button type="submit" disabled={busy}>{busy ? "Checking…" : "Log in"}</button>
        </div>
        <p id="login-error" className="error" role="alert">{error}</p>
      </form>
    </main>
  );
}
