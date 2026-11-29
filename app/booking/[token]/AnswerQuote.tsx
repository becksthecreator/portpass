"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

// Accept or decline the business's quote (29 Nov 2026). The answer names
// the quote it was given for, so a page left open on an older quote can't
// answer a newer one. Declining asks once more first.
export function AnswerQuote({ token, quoteSentAt, businessName }: { token: string; quoteSentAt: string; businessName: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"" | "accept_quote" | "decline_quote">("");
  const [declining, setDeclining] = useState(false);
  const [error, setError] = useState("");

  async function answer(action: "accept_quote" | "decline_quote") {
    setBusy(action);
    setError("");
    try {
      const response = await fetch(`/api/bookings/${token}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, quoteSentAt }) });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Something went wrong. Try again.");
        if (response.status === 409) router.refresh();
        return;
      }
      router.refresh();
    } catch {
      setError("We couldn't reach PortPass. Check your connection and try again.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="paypage-actions">
      {!declining ? (
        <>
          <button className="paypage-btn is-solid" type="button" disabled={busy !== ""} onClick={() => void answer("accept_quote")}>{busy === "accept_quote" ? "Accepting…" : "Accept the quote"}</button>
          <button className="paypage-btn" type="button" disabled={busy !== ""} onClick={() => setDeclining(true)}>Decline</button>
        </>
      ) : (
        <>
          <p className="paypage-muted">Decline the quote? Your request with {businessName} is then closed. You can always ask again.</p>
          <button className="paypage-btn" type="button" disabled={busy !== ""} onClick={() => void answer("decline_quote")}>{busy === "decline_quote" ? "Declining…" : "Yes, decline it"}</button>
          <button className="paypage-btn" type="button" disabled={busy !== ""} onClick={() => setDeclining(false)}>Keep it</button>
        </>
      )}
      {error && <p className="paypage-error" role="alert">{error}</p>}
    </div>
  );
}
