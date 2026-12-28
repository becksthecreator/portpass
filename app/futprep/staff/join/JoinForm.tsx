"use client";

import { FormEvent, useEffect, useState } from "react";
import { STAFF_PASSWORD_MAX, STAFF_PASSWORD_MIN } from "@/lib/staffPassword";

const INVALID = "This link has expired or was already used. Ask your coach lead for a new one.";

type Stage = "checking" | "invalid" | "form" | "done";

// Reads the token from after "#", takes it out of the address bar (and so
// out of history), then checks it with a POST. Nothing about the token is
// ever put in a URL the server sees.
export function JoinForm() {
  const [token, setToken] = useState("");
  const [stage, setStage] = useState<Stage>("checking");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ displayName: "", positionTitle: "Coach", bio: "", accountKey: "", pin: "", pinAgain: "" });

  useEffect(() => {
    const fromHash = window.location.hash.replace(/^#/, "").trim();
    if (fromHash) window.history.replaceState(null, "", window.location.pathname);
    if (!fromHash) {
      setStage("invalid");
      return;
    }
    setToken(fromHash);
    fetch("/api/futprep/staff/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "check", token: fromHash }) })
      // The reply is read to the end, so the request closes (an unread
      // body leaves it open in the browser, and the screenshots wait on it).
      .then(async (res) => {
        await res.text().catch(() => "");
        setStage(res.ok ? "form" : "invalid");
      })
      .catch(() => setStage("invalid"));
  }, []);

  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (form.pin !== form.pinAgain) return setError("The two passwords don't match.");
    setBusy(true);
    try {
      const res = await fetch("/api/futprep/staff/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "join", token, ...form }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
      if (res.ok) {
        setStage("done");
        return;
      }
      if (data.code === "invite_invalid") {
        setStage("invalid");
        return;
      }
      setError(data.error ?? "That didn't save. Try again in a minute.");
    } catch {
      setError("That didn't save. Try again in a minute.");
    } finally {
      setBusy(false);
    }
  }

  if (stage === "checking") return <p>Checking your link…</p>;
  if (stage === "invalid") {
    return (
      <>
        <h1>This link doesn&rsquo;t work.</h1>
        <p>{INVALID}</p>
      </>
    );
  }
  if (stage === "done") {
    return (
      <>
        <h1>Thanks. You&rsquo;re nearly in.</h1>
        <p>Your coach lead will check your details with you and switch your login on. After that, sign in at the Futprep staff page with your account name and password, and your profile will show on Futprep&rsquo;s page.</p>
      </>
    );
  }

  return (
    <>
      <h1>Make your coach profile.</h1>
      <p>Parents see your name, title and a few lines about you once your coach lead approves them. Your coach lead adds your photo.</p>
      <form className="staff-login-form" onSubmit={submit}>
        <label><span>Your name, as parents see it</span><input value={form.displayName} onChange={set("displayName")} maxLength={80} autoComplete="name" required /></label>
        <label><span>Title</span><input value={form.positionTitle} onChange={set("positionTitle")} maxLength={60} placeholder="Coach" /></label>
        <label><span>About you <small>(up to 600 characters)</small></span><textarea value={form.bio} onChange={set("bio")} maxLength={600} rows={4} placeholder="Where you played, what you coach, what you like about it." /></label>
        <label><span>Account name</span><input value={form.accountKey} onChange={set("accountKey")} placeholder="lowercase, no spaces" pattern="[a-z0-9_-]{3,40}" autoComplete="username" autoCapitalize="none" required /></label>
        <label><span>Password ({STAFF_PASSWORD_MIN}+ characters)</span><input type="password" autoComplete="new-password" minLength={STAFF_PASSWORD_MIN} maxLength={STAFF_PASSWORD_MAX} value={form.pin} onChange={set("pin")} required /></label>
        <label><span>Password again</span><input type="password" autoComplete="new-password" minLength={STAFF_PASSWORD_MIN} maxLength={STAFF_PASSWORD_MAX} value={form.pinAgain} onChange={set("pinAgain")} required /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary-button" disabled={busy} type="submit">{busy ? "Saving…" : "Send for approval →"}</button>
      </form>
    </>
  );
}
