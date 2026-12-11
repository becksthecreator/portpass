"use client";

import { useId, useState } from "react";

// "Join the waitlist" on a programme that isn't open yet: a parent's name
// and an email or a phone, nothing about the child. Nothing is sent to the
// parent; Futprep gets in touch when the programme opens.
export function WaitlistButton({ organizationSlug, programSlug, programName, businessName }: { organizationSlug: string; programSlug: string; programName: string; businessName: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ parentName: "", parentEmail: "", parentPhone: "", website: "" });
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) => setForm((current) => ({ ...current, [key]: event.target.value }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!form.parentName.trim()) return setError("Tell us your name.");
    if (!form.parentEmail.trim() && !form.parentPhone.trim()) return setError("Leave an email or a phone number so they can reach you.");
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/programme-interest", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ organizationSlug, programSlug, ...form }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not save this. Please try again.");
      setDone(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save this. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (done) return <p className="fm-waitlist-done" role="status">You&apos;re on the list. {businessName} will get in touch when {programName} opens.</p>;
  if (!open) return <button className="fm-btn fm-btn-soon" type="button" onClick={() => setOpen(true)} aria-expanded={false}>Join the waitlist</button>;
  return (
    <form className="fm-waitlist" onSubmit={submit} noValidate>
      <p>Leave your name and an email or a phone. {businessName} will contact you when {programName} opens. Nothing about your child is needed.</p>
      <label htmlFor={`${id}-name`}>Your name</label>
      <input id={`${id}-name`} autoComplete="name" value={form.parentName} onChange={set("parentName")} maxLength={120} required />
      <label htmlFor={`${id}-email`}>Email</label>
      <input id={`${id}-email`} type="email" autoComplete="email" value={form.parentEmail} onChange={set("parentEmail")} maxLength={254} />
      <label htmlFor={`${id}-phone`}>Phone</label>
      <input id={`${id}-phone`} type="tel" autoComplete="tel" value={form.parentPhone} onChange={set("parentPhone")} maxLength={40} />
      <div className="fm-waitlist-hp" aria-hidden="true">
        <label htmlFor={`${id}-website`}>Website</label>
        <input id={`${id}-website`} tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} />
      </div>
      {error && <p className="fm-waitlist-error" role="alert">{error}</p>}
      <button className="fm-btn" type="submit" disabled={busy}>{busy ? "Saving…" : "Join the waitlist"}</button>
    </form>
  );
}
