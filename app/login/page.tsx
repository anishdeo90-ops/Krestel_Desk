"use client";
import { useState } from "react";
import { api } from "@/components/kit";

export default function Login() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError(null);
    try {
      await api("POST", "/api/auth/login", f);
      window.location.href = "/dashboard";
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };
  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16 }}>
      <form className="card pad stack" style={{ width: "min(380px,100%)", padding: 28 }} onSubmit={submit}>
        <div className="row" style={{ gap: 10, marginBottom: 8 }}>
          <img src="/logo.svg" alt="" width={34} height={34} />
          <h1 style={{ fontSize: 20 }}>Kestrel Desk</h1>
        </div>
        <p className="muted small" style={{ margin: 0 }}>Sign in to your support workspace.</p>
        {error ? <div className="errbox" role="alert">{error}</div> : null}
        <label className="field">Email<input name="email" type="email" required autoComplete="username" autoFocus /></label>
        <label className="field">Password<input name="password" type="password" required autoComplete="current-password" /></label>
        <button className="btn primary" style={{ justifyContent: "center" }} disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </div>
  );
}
