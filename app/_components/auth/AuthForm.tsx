"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { MIN_PASSWORD_LENGTH, passwordProblem } from "@/lib/auth/password";
import { formatWait } from "@/lib/auth/sendErrors";
import { SECTIONS } from "@/lib/sections";
import { PhoneInput } from "../PhoneInput";

type Intent = "customer" | "business";

type SectionOption = { slug: string; name: string };

type Props = {
  mode: "login" | "signup";
  next?: string | null;
  initialIntent?: Intent | null;
  // From the categories table via the page; the compiled list is only the
  // fallback for a caller that has nothing better.
  sections?: SectionOption[];
  // "Continue with Google" comes first, and only when Google is switched on
  // in Supabase (lib/auth/google.ts); the page builds the href.
  google?: string | null;
  // A message from a failed Google round trip or an expired email link.
  notice?: string | null;
  // /login?forgot=1 (from an expired reset link) opens "Forgot password?".
  startForgot?: boolean;
  // Guest-first (2.1): a confirmation screen's "Save this to a free
  // PortPass account" arrives with the email and name already known.
  initialEmail?: string;
  initialName?: string;
  // Where the sign-up link came from (its utm_source), as a short tag.
  source?: string | null;
};

type Fields = { fullName: string; email: string; password: string; phone: string; businessName: string; section: string };

type View = "form" | "forgot" | "sent";

async function post(path: string, payload: Record<string, string>) {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const data = (await res.json().catch(() => ({}))) as { error?: string; next?: string; message?: string; confirm?: boolean; retryAfter?: number };
  return { ok: res.ok, data };
}

// One form for sign-in and both sign-up doors: email and password, through
// PortPass's own routes (app/api/auth/password/*) so the rate limits and the
// same-site check apply. The browser never talks to Supabase directly.
export function AuthForm({ mode, next, initialIntent = null, sections, google = null, notice = null, startForgot = false, initialEmail = "", initialName = "", source = null }: Props) {
  const sectionOptions: SectionOption[] = sections ?? SECTIONS.map((s) => ({ slug: s.slug, name: s.name }));
  const [intent, setIntent] = useState<Intent | null>(mode === "login" ? "customer" : initialIntent);
  const [fields, setFields] = useState<Fields>({ fullName: initialName, email: initialEmail, password: "", phone: "", businessName: "", section: "" });
  const [view, setView] = useState<View>(mode === "login" && startForgot ? "forgot" : "form");
  const [sentMessage, setSentMessage] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [waitSeconds, setWaitSeconds] = useState(0);

  function set<K extends keyof Fields>(key: K, value: Fields[K]) {
    setFields((f) => ({ ...f, [key]: value }));
  }

  async function signIn() {
    const { ok, data } = await post("/api/auth/password/login", { email: fields.email.trim(), password: fields.password, ...(next ? { next } : {}), ...(intent ? { intent } : {}) });
    if (!ok || !data.next) throw new Error(data.error ?? "We couldn’t sign you in. Try again.");
    window.location.assign(data.next);
  }

  async function signUp() {
    const payload: Record<string, string> = { email: fields.email.trim(), password: fields.password };
    if (next) payload.next = next;
    if (intent) payload.intent = intent;
    // A customer is asked for an email only (brief 18, F2); the name is
    // added on My account. A guest-first link may already carry one.
    if (fields.fullName.trim()) payload.fullName = fields.fullName.trim();
    if (source) payload.source = source;
    if (intent === "business") {
      payload.phone = fields.phone.trim();
      payload.businessName = fields.businessName.trim();
      payload.section = fields.section;
    }
    const { ok, data } = await post("/api/auth/password/signup", payload);
    if (!ok) {
      if (typeof data.retryAfter === "number" && data.retryAfter > 0) setWaitSeconds(data.retryAfter);
      throw new Error(data.error ?? "We couldn’t create your account. Try again.");
    }
    if (data.next) {
      window.location.assign(data.next);
      return;
    }
    setSentMessage(data.message ?? "Check your email for a link to confirm your account.");
    setView("sent");
    setBusy(false);
  }

  async function sendReset() {
    const { ok, data } = await post("/api/auth/password/forgot", { email: fields.email.trim() });
    if (!ok) throw new Error(data.error ?? "We couldn’t send the link. Try again in a minute.");
    setSentMessage(data.message ?? "");
    setView("sent");
    setBusy(false);
  }

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    setWaitSeconds(0);
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (mode === "login") {
      void run(signIn);
      return;
    }
    if (!intent) {
      setError("Choose one of the two options above.");
      return;
    }
    if (intent === "business" && !fields.fullName.trim()) {
      setError("Tell us your name.");
      return;
    }
    if (intent === "business" && (!fields.businessName.trim() || !fields.section)) {
      setError("Tell us your business name and which section it belongs in.");
      return;
    }
    // Checked here for a quick answer, and again on the server.
    const problem = passwordProblem(fields.password);
    if (problem) {
      setError(problem);
      return;
    }
    void run(signUp);
  }

  const signupHref = next ? `/signup?next=${encodeURIComponent(next)}` : "/signup";
  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : "/login";
  const waitLabel = waitSeconds > 0 ? formatWait(waitSeconds) : null;

  if (view === "sent") {
    return (
      <div className="auth-card">
        <div className="eyebrow"><span className="eyebrow-dot" />Check your email</div>
        <h1>{mode === "signup" ? "Confirm your email." : "Check your email."}</h1>
        <p className="auth-lead" role="status">{sentMessage}</p>
        <p className="auth-lead">We sent it to <strong>{fields.email.trim()}</strong>. The link works once and runs out soon, so use the newest one.</p>
        {mode === "signup" && <p className="auth-alt">Already have an account? <Link href={loginHref}>Sign in</Link>, or use Forgot password there to set a password.</p>}
        <p className="auth-alt">
          Wrong address?{" "}
          <button className="auth-link" type="button" onClick={() => { setView(mode === "login" ? "forgot" : "form"); setError(""); }}>Use a different email</button>
        </p>
      </div>
    );
  }

  if (view === "forgot") {
    return (
      <div className="auth-card">
        <div className="eyebrow"><span className="eyebrow-dot" />Forgot password</div>
        <h1>Set a new password.</h1>
        <p className="auth-lead">Enter your email and we’ll send a link to set a new password. This is also how you set your first password if you used to sign in with a code.</p>
        {notice && <p className="form-error" role="alert">{notice}</p>}
        <form className="auth-form" onSubmit={(e) => { e.preventDefault(); void run(sendReset); }}>
          <label><span>Email *</span><input type="email" inputMode="email" autoComplete="email" required maxLength={254} value={fields.email} onChange={(e) => set("email", e.target.value)} /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="auth-actions">
            <button className="primary-button" type="submit" disabled={busy}>{busy ? "Sending…" : "Send the link →"}</button>
          </div>
        </form>
        <p className="auth-alt">
          Remembered it?{" "}
          <button className="auth-link" type="button" onClick={() => { setView("form"); setError(""); }}>Back to sign in</button>
        </p>
      </div>
    );
  }

  return (
    <div className="auth-card">
      {mode === "signup" ? (
        <>
          <div className="eyebrow"><span className="eyebrow-dot" />Create your PortPass account</div>
          <h1>Which one are you?</h1>
          <div className="auth-doors" role="radiogroup" aria-label="Account type">
            <button type="button" role="radio" aria-checked={intent === "customer"} className={`auth-door${intent === "customer" ? " is-selected" : ""}`} onClick={() => setIntent("customer")}>
              <strong>I&rsquo;m booking or joining</strong>
              <span>Register a child, book a session or a class. Just your email and a password.</span>
            </button>
            <button type="button" role="radio" aria-checked={intent === "business"} className={`auth-door${intent === "business" ? " is-selected" : ""}`} onClick={() => setIntent("business")}>
              <strong>I run a business</strong>
              <span>Get your page, your bookings and a record of who has paid.</span>
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="eyebrow"><span className="eyebrow-dot" />Sign in</div>
          <h1>Sign in to PortPass.</h1>
          <p className="auth-lead">{google ? "Use Google, or your email and password." : "Use your email and password."}</p>
          <p className="auth-lead"><strong>First time with a password?</strong> Use Forgot password to set one.</p>
        </>
      )}

      {notice && <p className="form-error" role="alert">{notice}</p>}

      {google && (mode === "login" || intent) && (
        <>
          <a className="auth-google" href={`${google}${google.includes("?") ? "&" : "?"}intent=${intent ?? ""}`} rel="nofollow">
            <span className="auth-google-mark" aria-hidden="true">G</span>
            Continue with Google
          </a>
          <div className="auth-divider" role="separator"><span>or use your email</span></div>
        </>
      )}

      <form className="auth-form" onSubmit={onSubmit}>
        {mode === "signup" && intent === "business" && (
          <label><span>Your name *</span><input autoComplete="name" required maxLength={120} value={fields.fullName} onChange={(e) => set("fullName", e.target.value)} /></label>
        )}
        <label><span>Email *</span><input type="email" inputMode="email" autoComplete={mode === "login" ? "username" : "email"} required maxLength={254} value={fields.email} onChange={(e) => set("email", e.target.value)} /></label>
        <div>
          <label>
            <span>Password *</span>
            <input
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              required
              minLength={mode === "signup" ? MIN_PASSWORD_LENGTH : undefined}
              maxLength={200}
              value={fields.password}
              onChange={(e) => set("password", e.target.value)}
              aria-describedby="password-help"
            />
          </label>
          <p id="password-help" className="auth-hint">
            {mode === "signup" ? `At least ${MIN_PASSWORD_LENGTH} characters. ` : null}
            <button className="auth-text-button" type="button" aria-pressed={showPassword} onClick={() => setShowPassword((s) => !s)}>{showPassword ? "Hide password" : "Show password"}</button>
          </p>
        </div>
        {mode === "signup" && intent === "business" && (
          <label><span>Phone (WhatsApp) *</span><PhoneInput required value={fields.phone} onChange={(v) => set("phone", v)} /></label>
        )}
        {mode === "signup" && intent === "business" && (
          <>
            <label><span>Business name *</span><input autoComplete="organization" required maxLength={150} value={fields.businessName} onChange={(e) => set("businessName", e.target.value)} /></label>
            <label>
              <span>Section *</span>
              <select required value={fields.section} onChange={(e) => set("section", e.target.value)}>
                <option value="">Choose one</option>
                {sectionOptions.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
              </select>
            </label>
          </>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
            {waitLabel && <> You can try again in {waitLabel}.</>}
          </p>
        )}
        <div className="auth-actions">
          <button className="primary-button" type="submit" disabled={busy || (mode === "signup" && !intent)}>
            {busy ? (mode === "login" ? "Signing in…" : "Creating…") : mode === "login" ? "Sign in →" : "Create account →"}
          </button>
          {mode === "login" && (
            <button className="auth-text-button" type="button" onClick={() => { setView("forgot"); setError(""); }}>Forgot password?</button>
          )}
        </div>
      </form>

      <p className="auth-legal">By continuing you confirm you are 18 or older and agree to our <Link href="/terms">Terms of Service</Link> and <Link href="/privacy">Privacy Policy</Link>.</p>

      {mode === "login" ? (
        <>
          <p className="auth-alt">New here? You don&rsquo;t need an account to book. <Link href="/">Browse PortPass</Link>. Want one anyway? <Link href={signupHref}>Create an account</Link>.</p>
          <p className="auth-business-link"><Link href="/business">I run a business</Link></p>
        </>
      ) : (
        <p className="auth-alt">Already have an account? <Link href={loginHref}>Sign in</Link></p>
      )}
    </div>
  );
}
