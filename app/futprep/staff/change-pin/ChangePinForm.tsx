"use client";

import { FormEvent, useState } from "react";
import { isValidStaffPassword, STAFF_PASSWORD_MAX, STAFF_PASSWORD_MIN, STAFF_PASSWORD_RULE } from "@/lib/staffPassword";

export function ChangePinForm() {
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (newPin !== confirmPin) return setError("New password and confirmation don't match.");
    if (!isValidStaffPassword(newPin)) return setError(STAFF_PASSWORD_RULE);

    setBusy(true);
    try {
      const response = await fetch("/api/futprep/staff/change-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPin, newPin }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not update the password.");
      setDone(true);
      setCurrentPin("");
      setNewPin("");
      setConfirmPin("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the password.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="change-pin-form">
        <p className="coach-manager-message">Your password has been updated. Use it next time you sign in.</p>
        <button type="button" className="secondary-button" onClick={() => setDone(false)}>Change it again</button>
      </div>
    );
  }

  return (
    <form className="change-pin-form" onSubmit={submit}>
      <label><span>Current password or PIN</span><input type="password" autoComplete="current-password" value={currentPin} onChange={(e) => setCurrentPin(e.target.value)} required /></label>
      <label><span>New password ({STAFF_PASSWORD_MIN}+ characters)</span><input type="password" autoComplete="new-password" minLength={STAFF_PASSWORD_MIN} maxLength={STAFF_PASSWORD_MAX} value={newPin} onChange={(e) => setNewPin(e.target.value)} required /></label>
      <label><span>Confirm new password</span><input type="password" autoComplete="new-password" value={confirmPin} onChange={(e) => setConfirmPin(e.target.value)} required /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="primary-button" type="submit" disabled={busy}>{busy ? "Updating…" : "Update password →"}</button>
    </form>
  );
}
