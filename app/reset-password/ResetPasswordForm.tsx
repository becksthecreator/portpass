"use client";

import { FormEvent, useState } from "react";
import { MIN_PASSWORD_LENGTH, passwordProblem } from "@/lib/auth/password";

export function ResetPasswordForm({ email }: { email: string | null }) {
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    // Checked here for a quick answer, and again on the server.
    const problem = passwordProblem(password);
    if (problem) return setError(problem);
    if (password !== again) return setError("The two passwords don’t match.");
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/password/update", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string; next?: string };
      if (!res.ok || !data.next) throw new Error(data.error ?? "We couldn’t save that password. Try again.");
      window.location.assign(data.next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn’t save that password. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="auth-card">
      <div className="eyebrow"><span className="eyebrow-dot" />Set a new password</div>
      <h1>Choose your password.</h1>
      <p className="auth-lead">{email ? <>For <strong>{email}</strong>. </> : null}Use at least {MIN_PASSWORD_LENGTH} characters, and one you don’t use anywhere else.</p>
      <form className="auth-form" onSubmit={onSubmit}>
        {/* Lets a password manager save the new password against the right email. */}
        {email && <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />}
        <label>
          <span>New password *</span>
          <input type={show ? "text" : "password"} autoComplete="new-password" required minLength={MIN_PASSWORD_LENGTH} maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <div>
          <label>
            <span>Type it again *</span>
            <input type={show ? "text" : "password"} autoComplete="new-password" required minLength={MIN_PASSWORD_LENGTH} maxLength={200} value={again} onChange={(e) => setAgain(e.target.value)} />
          </label>
          <p className="auth-hint">
            <button className="auth-text-button" type="button" aria-pressed={show} onClick={() => setShow((s) => !s)}>{show ? "Hide passwords" : "Show passwords"}</button>
          </p>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="auth-actions">
          <button className="primary-button" type="submit" disabled={busy}>{busy ? "Saving…" : "Save and continue →"}</button>
        </div>
      </form>
    </div>
  );
}
