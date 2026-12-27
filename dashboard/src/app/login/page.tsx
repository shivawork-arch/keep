"use client";

import { useState, type FormEvent } from "react";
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
      <h1 className="title">KEEP<small>What this team decided, and why</small></h1>
      <form method="post" onSubmit={submit}>
        <label htmlFor="password">Password</label>
        <div className="askrow">
          <input id="password" name="password" type="password" required
                 autoComplete="current-password" autoFocus aria-describedby="login-error" />
          <button type="submit" disabled={busy}>{busy ? "Checking…" : "Log in"}</button>
        </div>
        <p id="login-error" className="error" role="alert">{error}</p>
      </form>
    </main>
  );
}
