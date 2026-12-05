"use client";

import { FormEvent, useState } from "react";
import { PROMOTIONS_WORDING, type PromotionChoice } from "@/lib/promotions";

// My account → Contact preferences: offers and news from PortPass, by
// email and by text or WhatsApp. Booking and class emails are not
// affected: those always come.
export function ContactPreferencesForm({ current, hasPhone }: { current: PromotionChoice; hasPhone: boolean }) {
  const [choice, setChoice] = useState<PromotionChoice>(current);
  const [saved, setSaved] = useState<PromotionChoice>(current);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const changed = choice.email !== saved.email || choice.text !== saved.text;

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/account/contact-preferences", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(choice) });
      const data = (await res.json().catch(() => ({}))) as { error?: string; email?: boolean; text?: boolean };
      if (!res.ok) throw new Error(data.error ?? "Could not save your choice. Please try again.");
      const now = { email: data.email === true, text: data.text === true };
      setSaved(now);
      setChoice(now);
      setMessage({ ok: true, text: "Saved." });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : "Could not save your choice. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="account-contact" onSubmit={save}>
      <fieldset className="promo-choice">
        <legend>{PROMOTIONS_WORDING.question}</legend>
        <label>
          <input type="checkbox" checked={choice.email} onChange={(e) => setChoice({ ...choice, email: e.target.checked })} />
          <span>{PROMOTIONS_WORDING.email}</span>
        </label>
        <label>
          <input type="checkbox" checked={choice.text} disabled={!hasPhone && !choice.text} onChange={(e) => setChoice({ ...choice, text: e.target.checked })} />
          <span>{PROMOTIONS_WORDING.text}</span>
        </label>
        <small>{hasPhone ? "Emails and messages about your bookings and classes always come, whatever you choose here." : "Texts need a phone number on your account. Emails and messages about your bookings and classes always come, whatever you choose here."}</small>
      </fieldset>
      {message && <p className={message.ok ? "account-saved" : "form-error"} role={message.ok ? "status" : "alert"}>{message.text}</p>}
      <button className="primary-button" type="submit" disabled={busy || !changed}>{busy ? "Saving…" : "Save my choice"}</button>
    </form>
  );
}
