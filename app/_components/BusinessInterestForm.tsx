"use client";

import { FormEvent, useState } from "react";
import { PrivacyNote } from "@/app/_components/PrivacyNote";
import type { InterestCategory } from "@/lib/interestCategories";

// "Tell us about your business and we'll set up your page" (Adon's fix 2,
// 8 Dec 2026), on an industry page with nobody on it yet. It reuses the
// interest lead path (/api/interest -> interest_submissions, seen in Admin
// with the rest): the business name and what they do go in the note, the
// one contact box is filed as an email if it has an @, a phone if not.
// Nothing is sent to the person; a founder follows up by hand.
export function BusinessInterestForm({ category, industryName }: { category: InterestCategory; industryName: string }) {
  const [businessName, setBusinessName] = useState("");
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [what, setWhat] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reach = contact.trim();
    if (!businessName.trim() || !name.trim() || !reach) {
      setError("Tell us your business name, your name, and a phone number or email.");
      return;
    }
    setError("");
    setBusy(true);
    const isEmail = reach.includes("@");
    const note = [`Business: ${businessName.trim()}`, `Industry: ${industryName}`, what.trim() ? `What they do: ${what.trim()}` : ""].filter(Boolean).join(". ");
    try {
      const response = await fetch("/api/interest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, name: name.trim(), email: isEmail ? reach : "", phone: isEmail ? "" : reach, note }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "Could not send this. Please try again.");
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send this. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <section className="confirmation" aria-live="polite">
        <span className="confirmation-mark">✓</span>
        <div className="eyebrow"><span className="eyebrow-dot" />Noted</div>
        <h2>Thanks. We&rsquo;ll be in touch.</h2>
        <p>A founder will contact you about setting up your page.</p>
      </section>
    );
  }

  return (
    <form className="application-form" onSubmit={submit}>
      <div className="form-grid">
        <label><span>Business name</span><input value={businessName} maxLength={150} autoComplete="organization" onChange={(e) => setBusinessName(e.target.value)} /></label>
        <label><span>Your name</span><input value={name} maxLength={120} autoComplete="name" onChange={(e) => setName(e.target.value)} /></label>
        <label className="full-field"><span>Phone or email</span><input value={contact} maxLength={180} inputMode="email" autoComplete="email" onChange={(e) => setContact(e.target.value)} /></label>
        <label className="full-field"><span>What you do, in one line</span><input value={what} maxLength={200} onChange={(e) => setWhat(e.target.value)} /></label>
      </div>
      {error && <p className="form-error">{error}</p>}
      <PrivacyNote />
      <div className="form-submit">
        <button className="primary-button" disabled={busy} type="submit">{busy ? "Sending…" : "Tell us"}</button>
      </div>
    </form>
  );
}
