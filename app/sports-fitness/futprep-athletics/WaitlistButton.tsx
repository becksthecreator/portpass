"use client";

import { useId, useState } from "react";

// One "Join the waitlist" for every programme that isn't open yet (HQ for
// Bex, 12 Dec: one form with a programme choice). A parent's name and an
// email or a phone, nothing about the child. Nothing is sent to the parent;
// Futprep gets in touch when the programme opens.
export function WaitlistButton({ organizationSlug, programmes, businessName }: { organizationSlug: string; programmes: { slug: string; title: string }[]; businessName: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState({ programSlug: programmes.length === 1 ? programmes[0].slug : "", parentName: "", parentEmail: "", parentPhone: "", website: "" });
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((current) => ({ ...current, [key]: event.target.value }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const chosen = programmes.find((programme) => programme.slug === form.programSlug);
    if (!chosen) return setError("Choose a programme.");
    if (!form.parentName.trim()) return setError("Tell us your name.");
    if (!form.parentEmail.trim() && !form.parentPhone.trim()) return setError("Leave an email or a phone number so they can reach you.");
    setBusy(true);
    setError("");
    try {
      const { programSlug, ...rest } = form;
      const res = await fetch("/api/programme-interest", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ organizationSlug, programSlug, ...rest }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not save this. Please try again.");
      setDone(chosen.title);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save this. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (done) return <p className="fm-waitlist-done" role="status">You&apos;re on the list for {done}. {businessName} will get in touch when it opens.</p>;
  if (!open) return <button className="fm-btn" type="button" onClick={() => setOpen(true)} aria-expanded={false}>Join the waitlist</button>;
  return (
    <form className="fm-waitlist" onSubmit={submit} noValidate>
      <p>Leave your name and an email or a phone. {businessName} will contact you when it opens. Nothing about your child is needed.</p>
      <label htmlFor={`${id}-programme`}>Programme</label>
      <select id={`${id}-programme`} value={form.programSlug} onChange={set("programSlug")} required>
        {programmes.length > 1 && <option value="">Choose a programme</option>}
        {programmes.map((programme) => <option key={programme.slug} value={programme.slug}>{programme.title}</option>)}
      </select>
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
