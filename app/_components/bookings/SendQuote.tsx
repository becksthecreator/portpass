"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useId, useState } from "react";
import { QUOTE_NOTE_MAX } from "@/lib/bookings/quote";

// "Send a quote" on a new booking request (29 Nov 2026): a price, a day,
// a time if you have one, and a short note. The customer is emailed a link
// to accept or decline. Accepting confirms the booking at that price; money
// is asked for afterwards with a payment request, as for any booking.
export function SendQuote({ endpoint, customerFirstName, replacing, minDate }: { endpoint: string; customerFirstName: string; replacing: boolean; minDate: string }) {
  const router = useRouter();
  const ids = { price: useId(), date: useId(), time: useId(), note: useId() };
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const who = customerFirstName || "the customer";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ price, date, time, note }) });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Could not send the quote.");
        return;
      }
      setOpen(false);
      setPrice("");
      setDate("");
      setTime("");
      setNote("");
      router.refresh();
    } catch {
      setError("Could not reach PortPass. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <div className="bkg-buttons">
        <button className="auth-text-button bkg-quote-open" type="button" onClick={() => setOpen(true)}>{replacing ? "Send a new quote" : "Send a quote"}</button>
      </div>
    );
  }

  return (
    <form className="bkg-quote" onSubmit={submit}>
      <p className="bkg-quote-lead">{replacing ? `A new quote replaces the one ${who} has now.` : `Send ${who} a price and a day.`} They accept or decline it from their link. Nothing is charged.</p>
      <div className="bkg-two">
        <label htmlFor={ids.price}>
          <span>Price (BSD) *</span>
          <input id={ids.price} type="text" inputMode="decimal" required maxLength={12} placeholder="180" value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
        <label htmlFor={ids.date}>
          <span>Day *</span>
          <input id={ids.date} type="date" required min={minDate} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      <label htmlFor={ids.time}>
        <span>Time</span>
        <input id={ids.time} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      </label>
      <label htmlFor={ids.note}>
        <span>Note for {who}</span>
        <textarea id={ids.note} rows={3} maxLength={QUOTE_NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What's included, how long it takes" />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="bkg-buttons">
        <button className="primary-button" type="submit" disabled={busy}>{busy ? "Sending…" : `Send the quote to ${who}`}</button>
        <button className="auth-text-button" type="button" disabled={busy} onClick={() => { setOpen(false); setError(""); }}>Not now</button>
      </div>
    </form>
  );
}
