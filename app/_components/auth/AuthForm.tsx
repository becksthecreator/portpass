"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { formatWait } from "@/lib/auth/sendErrors";
import { OtpForm } from "./OtpForm";

type Intent = "customer" | "business";
type View = "signin" | "signup" | "forgot" | "forgot-sent" | "check-email" | "code";

type Props = {
  initialView: "signin" | "signup";
  next?: string | null;
  // From /signup?as=… (guest-first links): kept with the new account and
  // used once it exists. Nobody is asked up front any more.
  initialIntent?: Intent | null;
  // "Continue with Google" hrefs, or null while Google is off in Supabase.
  googleLogin?: string | null;
  googleSignup?: string | null;
  // False while Supabase signs new accounts in without confirming their
  // email; passwords aren't used at all then, and both sides offer the
  // emailed code only (lib/auth/settings.ts).
  passwordSignUp: boolean;
  phoneEnabled?: boolean;
  notice?: string | null;
  initialEmail?: string;
  initialName?: string;
  source?: string | null;
};

type Answer = { ok?: boolean; error?: string; code?: string; next?: string; retryAfter?: number };

async function post(path: string, payload: Record<string, unknown>): Promise<{ ok: boolean; data: Answer }> {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const data = (await res.json().catch(() => ({}))) as Answer;
  return { ok: res.ok, data };
}

// The one door (normal sign-in brief): sign in with email and password,
// "New here? Create an account" switching in place, "Forgot password?",
// and "Forgot password?". No 6-digit code on the screen (Bex, 3 Dec: "i dont
// like the 6 digit code"): the code view stays only for when passwords are
// switched off (passwordSignUp false), and the code routes stay for the
// test scripts.
export function AuthForm({ initialView, next = null, initialIntent = null, googleLogin = null, googleSignup = null, passwordSignUp, phoneEnabled = false, notice = null, initialEmail = "", initialName = "", source = null }: Props) {
  const [view, setView] = useState<View>(!passwordSignUp ? "code" : initialView);
  const [codeMode, setCodeMode] = useState<"login" | "signup">(initialView === "signup" ? "signup" : "login");
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState(initialName);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [errorCode, setErrorCode] = useState("");
  const [wait, setWait] = useState(0);

  // A new step starts at the top of the card on a phone.
  const [firstView] = useState(view);
  useEffect(() => {
    if (view !== firstView) window.scrollTo({ top: 0 });
  }, [view, firstView]);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  function go(to: View) {
    setView(to);
    setError("");
    setErrorCode("");
    setPassword("");
    setShow(false);
    // /login and /signup are the same door; the address bar follows along
    // so a refresh or a shared link opens the same side.
    if (to === "signin" || to === "signup") {
      const path = to === "signup" ? "/signup" : "/login";
      const query = next ? `?next=${encodeURIComponent(next)}` : "";
      window.history.replaceState(null, "", `${path}${query}`);
      document.title = to === "signup" ? "Create an account | PortPass Bahamas" : "Sign in | PortPass Bahamas";
    }
  }

  function toCode(mode: "login" | "signup") {
    setCodeMode(mode);
    go("code");
  }

  async function run(path: string, payload: Record<string, unknown>, onOk: (data: Answer) => void) {
    setBusy(true);
    setError("");
    setErrorCode("");
    try {
      const { ok, data } = await post(path, payload);
      if (!ok) {
        if (typeof data.retryAfter === "number" && data.retryAfter > 0) setWait(Math.min(data.retryAfter, 3600));
        setErrorCode(data.code ?? "");
        setError(data.error ?? "Something went wrong. Please try again.");
        setBusy(false);
        return;
      }
      onOk(data);
      setBusy(false);
    } catch {
      setError("We couldn’t reach PortPass. Check your connection and try again.");
      setBusy(false);
    }
  }

  function onSignIn(event: FormEvent) {
    event.preventDefault();
    void run("/api/auth/password/signin", { email: email.trim(), password, next: next ?? undefined }, (data) => {
      setBusy(true);
      window.location.assign(data.next ?? "/account");
    });
  }

  function onSignUp(event: FormEvent) {
    event.preventDefault();
    // No password yet: it is chosen after the email is confirmed, so nobody
    // can set one on an address they don't own (security review of #311).
    const payload: Record<string, unknown> = { email: email.trim(), next: next ?? undefined };
    if (fullName.trim()) payload.fullName = fullName.trim();
    if (initialIntent) payload.intent = initialIntent;
    if (source) payload.source = source;
    void run("/api/auth/password/signup", payload, () => {
      setWait(30);
      setView("check-email");
    });
  }

  function resend() {
    void run("/api/auth/password/resend", { email: email.trim() }, () => setWait(60));
  }

  function onForgot(event: FormEvent) {
    event.preventDefault();
    void run("/api/auth/password/forgot", { email: email.trim() }, () => {
      setWait(60);
      setView("forgot-sent");
    });
  }

  const waitLabel = wait > 0 ? formatWait(wait) : null;
  const withIntent = (href: string) => (initialIntent ? `${href}${href.includes("?") ? "&" : "?"}intent=${initialIntent}` : href);

  if (view === "code") {
    return (
      <OtpForm
        mode={codeMode}
        fallback
        onBack={passwordSignUp ? () => go(codeMode === "signup" ? "signup" : "signin") : undefined}
        onSwitch={codeMode === "signup" && !passwordSignUp ? () => { setCodeMode("login"); go("signin"); } : undefined}
        next={next}
        initialIntent={initialIntent}
        source={source}
        phoneEnabled={phoneEnabled}
        google={codeMode === "signup" ? googleSignup : googleLogin}
        notice={notice}
        initialEmail={email}
        initialName={fullName}
      />
    );
  }

  if (view === "check-email" || view === "forgot-sent") {
    const reset = view === "forgot-sent";
    return (
      <div className="auth-card">
        <div className="eyebrow"><span className="eyebrow-dot" />Check your email</div>
        <h1>{reset ? "Check your email for a reset link." : "Confirm your email."}</h1>
        {reset ? (
          <p className="auth-lead">If there&rsquo;s a PortPass account for <strong>{email.trim()}</strong>, we&rsquo;ve sent a link to set a new password. It works once, so use the newest email.</p>
        ) : (
          <p className="auth-lead">We&rsquo;ve sent a link to <strong>{email.trim()}</strong>. Open it to confirm it&rsquo;s you, then choose your password. If this email already has an account, sign in instead or reset your password.</p>
        )}
        <p className="auth-hint">Nothing there after a minute? Check spam and promotions.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="auth-actions">
          <button className="auth-text-button" type="button" disabled={busy || wait > 0} onClick={() => (reset ? void run("/api/auth/password/forgot", { email: email.trim() }, () => setWait(60)) : resend())}>
            {waitLabel ? `You can ask again in ${waitLabel}` : reset ? "Send the reset link again" : "Send the link again"}
          </button>
        </div>
        <p className="auth-alt">
          Wrong address? <button className="auth-link" type="button" onClick={() => go(reset ? "forgot" : "signup")}>Use a different email</button>
          {" · "}
          <button className="auth-link" type="button" onClick={() => go("signin")}>Back to sign in</button>
        </p>
      </div>
    );
  }

  if (view === "forgot") {
    return (
      <div className="auth-card">
        <div className="eyebrow"><span className="eyebrow-dot" />Forgot password</div>
        <h1>Reset your password.</h1>
        <p className="auth-lead">Type the email you sign in with. We&rsquo;ll send a link to set a new password.</p>
        <form className="auth-form" onSubmit={onForgot}>
          <label><span>Email</span><input type="email" inputMode="email" autoComplete="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="auth-actions">
            <button className="primary-button" type="submit" disabled={busy || wait > 0}>{busy ? "Sending…" : waitLabel ? `Wait ${waitLabel}` : "Send reset link →"}</button>
          </div>
        </form>
        <p className="auth-alt"><button className="auth-link" type="button" onClick={() => go("signin")}>← Back to sign in</button></p>
      </div>
    );
  }

  const signup = view === "signup";
  const google = signup ? googleSignup : googleLogin;
  return (
    <div className="auth-card">
      <div className="eyebrow"><span className="eyebrow-dot" />{signup ? "Create your PortPass account" : "Sign in"}</div>
      <h1>{signup ? "Create your account." : "Sign in to PortPass."}</h1>
      <p className="auth-lead">{signup ? "One account for booking, joining or running your business. You’ll choose a password once you’ve confirmed your email." : "Use your email and password."}</p>

      {notice && <p className="form-error" role="alert">{notice}</p>}

      {google && (
        <>
          <a className="auth-google" href={withIntent(google)} rel="nofollow">
            <span className="auth-google-mark" aria-hidden="true">G</span>
            Continue with Google
          </a>
          <div className="auth-divider" role="separator"><span>or use your email</span></div>
        </>
      )}

      <form className="auth-form" onSubmit={signup ? onSignUp : onSignIn}>
        {signup && (
          <label><span>Your name</span><input autoComplete="name" maxLength={120} value={fullName} onChange={(e) => setFullName(e.target.value)} /></label>
        )}
        <label><span>Email</span><input type="email" inputMode="email" autoComplete={signup ? "email" : "username"} required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        {!signup && (
          <div className="auth-field">
            <div className="auth-label-row">
              <label htmlFor="auth-password">Password</label>
              <button className="auth-link auth-small" type="button" onClick={() => go("forgot")}>Forgot password?</button>
            </div>
            <div className="auth-password">
              <input id="auth-password" type={show ? "text" : "password"} autoComplete="current-password" required maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)} />
              <button className="auth-show" type="button" onClick={() => setShow((s) => !s)} aria-pressed={show} aria-controls="auth-password">{show ? "Hide" : "Show"}</button>
            </div>
          </div>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
            {waitLabel && <> You can try again in {waitLabel}.</>}
            {errorCode === "unconfirmed" && <> <button className="auth-link" type="button" disabled={busy || wait > 0} onClick={() => resend()}>Send the link again</button></>}
            {errorCode === "wrong_password" && <> <button className="auth-link" type="button" onClick={() => go("forgot")}>Reset it</button></>}
            {errorCode === "not_available" && <> <button className="auth-link" type="button" onClick={() => toCode(signup ? "signup" : "login")}>Use a code</button></>}
            {errorCode === "needs_code" && <> <button className="auth-link" type="button" onClick={() => go("forgot")}>Forgot password?</button></>}
          </p>
        )}
        <div className="auth-actions">
          <button className="primary-button" type="submit" disabled={busy || wait > 0}>{busy ? (signup ? "Creating…" : "Signing in…") : waitLabel ? `Wait ${waitLabel}` : signup ? "Create account →" : "Sign in →"}</button>
        </div>
      </form>

      {signup ? (
        <>
          <p className="auth-legal">By creating an account you confirm you are 18 or older and agree to our <Link href="/terms">Terms of Service</Link> and <Link href="/privacy">Privacy Policy</Link>.</p>
          <p className="auth-alt">Already have an account? <button className="auth-link" type="button" onClick={() => go("signin")}>Sign in</button></p>
        </>
      ) : (
        <>
          <p className="auth-alt">New here? <button className="auth-link" type="button" onClick={() => (passwordSignUp ? go("signup") : toCode("signup"))}>Create an account</button>. You don&rsquo;t need one to book: <Link href="/">browse PortPass</Link>.</p>
          <p className="auth-business-link"><Link href="/business">I run a business</Link></p>
        </>
      )}
    </div>
  );
}
