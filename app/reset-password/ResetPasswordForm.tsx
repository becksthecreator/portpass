"use client";

import { FormEvent, useState } from "react";
import { PASSWORD_HINT, passwordProblem, SECOND_STEP_NEEDED, secondStepHref as stepHref } from "@/lib/auth/password";

// "Choose a password for your account" (a new account, just confirmed) or
// "Choose a new password" (a reset link): one field with Show, the password
// rules, then on to ?next= or wherever this account normally lands. When
// the session isn't fresh (no reset link, code or confirmation in the last
// 15 minutes) the current password is asked for too (needsCurrent). An
// account with two-step login that hasn't entered its code this session is
// sent to enter it first (secondStepHref), and comes back here.
export function ResetPasswordForm({ email, choosing = false, next = null, needsCurrent = false, secondStepHref = null }: { email: string; choosing?: boolean; next?: string | null; needsCurrent?: boolean; secondStepHref?: string | null }) {
  const [password, setPassword] = useState("");
  const [current, setCurrent] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [stepLink, setStepLink] = useState<string | null>(secondStepHref);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const problem = passwordProblem(password, email);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/password/update", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password, currentPassword: needsCurrent ? current : undefined, next: next ?? undefined }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string; next?: string };
      if (data.code === "second_step") {
        setStepLink(stepHref(`${window.location.pathname}${window.location.search}`));
        setBusy(false);
        return;
      }
      if (!res.ok) throw new Error(data.error ?? "We couldn’t save the new password. Please try again.");
      window.location.assign(data.next ?? "/account");
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn’t save the new password. Please try again.");
      setBusy(false);
    }
  }

  if (stepLink) {
    return (
      <div className="auth-card">
        <div className="eyebrow"><span className="eyebrow-dot" />Two-step login</div>
        <h1>Enter your code first.</h1>
        <p className="auth-lead">{SECOND_STEP_NEEDED} You&rsquo;ll come straight back here.</p>
        <div className="auth-actions">
          <a className="primary-button" href={stepLink}>Enter my code →</a>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-card">
      <div className="eyebrow"><span className="eyebrow-dot" />{choosing ? "Email confirmed" : "Set a new password"}</div>
      <h1>{choosing ? "Choose a password for your account." : "Choose a new password."}</h1>
      {email && (
        <p className="auth-lead">
          {choosing ? <>For <strong>{email}</strong>. You&rsquo;ll sign in with this email and password from now on.</> : <>For <strong>{email}</strong>. You&rsquo;ll stay signed in on this device.</>}
        </p>
      )}
      <form className="auth-form" onSubmit={onSubmit}>
        <input type="email" autoComplete="username" value={email} readOnly hidden />
        {needsCurrent && (
          <div className="auth-field">
            <div className="auth-label-row"><label htmlFor="current-password">Current password</label></div>
            <input id="current-password" type="password" autoComplete="current-password" required maxLength={200} value={current} onChange={(e) => setCurrent(e.target.value)} aria-describedby="current-password-hint" />
            <p id="current-password-hint" className="auth-hint">No password yet, or forgotten it? Sign out, then use “Forgot password?” on the sign-in page.</p>
          </div>
        )}
        <div className="auth-field">
          <div className="auth-label-row"><label htmlFor="new-password">{choosing ? "Password" : "New password"}</label></div>
          <div className="auth-password">
            <input id="new-password" type={show ? "text" : "password"} autoComplete="new-password" required minLength={10} maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby="new-password-hint" />
            <button className="auth-show" type="button" onClick={() => setShow((s) => !s)} aria-pressed={show} aria-controls="new-password">{show ? "Hide" : "Show"}</button>
          </div>
          <p id="new-password-hint" className="auth-hint">{PASSWORD_HINT}</p>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="auth-actions">
          <button className="primary-button" type="submit" disabled={busy}>{busy ? "Saving…" : "Save and continue →"}</button>
        </div>
      </form>
    </div>
  );
}
