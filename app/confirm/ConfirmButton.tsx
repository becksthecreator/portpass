"use client";

import Link from "next/link";
import { useState } from "react";

// The one tap that proves the emailed link (POST /api/auth/confirm).
export function ConfirmButton({ tokenHash, type }: { tokenHash: string; type: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function go() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token_hash: tokenHash, type }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string; next?: string };
      if (!res.ok || !data.next) throw new Error(data.error ?? "That link didn’t work. Ask for a new one from the sign-in page.");
      window.location.assign(data.next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That link didn’t work. Ask for a new one from the sign-in page.");
      setBusy(false);
    }
  }

  return (
    <>
      {error && (
        <p className="form-error" role="alert">
          {error} <Link href="/login">Go to sign in</Link>
        </p>
      )}
      <div className="auth-actions">
        <button className="primary-button" type="button" disabled={busy} onClick={() => void go()}>{busy ? "Checking…" : "Continue →"}</button>
      </div>
    </>
  );
}
