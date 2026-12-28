"use client";
import { FormEvent, useState } from "react";
import { STAFF_PASSWORD_MAX, STAFF_PASSWORD_MIN } from "@/lib/staffPassword";
import { missingForLogin } from "@/lib/futprepRoles";

type StaffAccount = { id: number; name: string; accountKey: string; role: "admin" | "coach" | "ceo" | "helper"; active: boolean; pinChangedAt: string | null; email: string | null; canViewMedical: boolean; isOwner: boolean };
type WithoutLogin = { id: number; name: string; role: string; email: string | null };
type Everyone = { accounts?: StaffAccount[]; withoutLogin?: WithoutLogin[]; ownerStates?: Record<number, string>; error?: string };

const ROLE_LABEL: Record<StaffAccount["role"], string> = {
  admin: "Admin",
  coach: "Coach",
  ceo: "CEO",
  helper: "Helper",
};

// Marking only asks; a PortPass founder gives the owner access in Admin ->
// People (db/futprepOwner.ts), so a staff PIN alone never makes an owner.
// This screen never says whether an address has a PortPass sign-in.
const OWNER_STEP: Record<"granted" | "needs_email" | "waiting", (name: string, email: string | null) => string> = {
  granted: (name) => `${name} has owner access to Futprep on PortPass. /business/futprep opens for them when they sign in.`,
  needs_email: (name) => `${name} is marked as the owner. Add their email above, then press "Check owner access".`,
  waiting: (name, email) => `${name} is marked as the owner. Once they have signed in at portpassbahamas.com/login with ${email}, a PortPass founder checks with them and gives owner access. PortPass doesn't make the sign-in or send an invite.`,
};

const OWNER_FLAG: Record<string, string> = {
  granted: "Owner access on PortPass",
  needs_email: "Owner: needs email",
  waiting: "Owner: waiting for a founder",
};

// canManageCeo: only the CEO login may create a CEO login or switch one
// off or on (the server enforces it; this just hides what would be refused).
// canSetMedical: only the CEO switches an admin login's medical view.
// canGiveLogins: false for the PortPass owner, who never gives a login or a PIN.
export function AccountsManager({ initialAccounts, initialWithoutLogin, currentAccountKey, canManageCeo, canSetMedical, initialOwnerStates, canGiveLogins = true }: { initialAccounts: StaffAccount[]; initialWithoutLogin: WithoutLogin[]; currentAccountKey: string; canManageCeo: boolean; canSetMedical: boolean; initialOwnerStates: Record<number, string>; canGiveLogins?: boolean }) {
  const [accounts, setAccounts] = useState(initialAccounts);
  const [withoutLogin, setWithoutLogin] = useState(initialWithoutLogin);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [ownerStates, setOwnerStates] = useState<Record<number, string>>(initialOwnerStates);

  function apply(data: Everyone) {
    if (data.accounts) setAccounts(data.accounts);
    if (data.withoutLogin) setWithoutLogin(data.withoutLogin);
    if (data.ownerStates) setOwnerStates(data.ownerStates);
  }

  async function send(method: "POST" | "PATCH", path: string, payload: Record<string, unknown>): Promise<(Everyone & Record<string, unknown>) | null> {
    setError("");
    setMessage("");
    const response = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }).catch(() => null);
    const data = response ? ((await response.json().catch(() => ({}))) as Everyone & Record<string, unknown>) : { error: "No connection. Try again." };
    if (!response || !response.ok) {
      setError(data.error ?? "Could not save.");
      return null;
    }
    apply(data);
    return data;
  }

  async function toggleActive(account: StaffAccount) {
    await send("PATCH", "/api/futprep/staff/accounts", { id: account.id, active: !account.active });
  }

  // Where this person's reminders and private-session requests are emailed.
  async function saveEmail(event: FormEvent<HTMLFormElement>, account: StaffAccount) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email") ?? "");
    if (await send("PATCH", "/api/futprep/staff/accounts", { id: account.id, email })) setMessage(`Email saved for ${account.name}.`);
  }

  async function setMedical(account: StaffAccount, value: boolean) {
    if (await send("PATCH", "/api/futprep/staff/accounts", { id: account.id, canViewMedical: value })) {
      setMessage(value ? `${account.name} can see children's medical details now.` : `${account.name} no longer sees children's medical details.`);
    }
  }

  async function markOwner(account: StaffAccount) {
    const data = await send("POST", "/api/futprep/staff/accounts/owner", { id: account.id });
    if (!data) return;
    const state = data.state as keyof typeof OWNER_STEP;
    setMessage(OWNER_STEP[state]?.(String(data.name ?? account.name), (data.email as string | null) ?? null) ?? "Saved.");
  }

  async function giveLogin(event: FormEvent<HTMLFormElement>, person: WithoutLogin) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    setBusy(true);
    const data = await send("POST", "/api/futprep/staff/accounts", { action: "login", id: person.id, accountKey: form.get("accountKey"), role: form.get("role"), pin: form.get("pin") });
    setBusy(false);
    if (data) {
      setMessage(`${person.name} has a login now. Tell them the account name and password in person; they change the password after signing in.`);
      formEl.reset();
    }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    setBusy(true);
    const data = await send("POST", "/api/futprep/staff/accounts", { name: form.get("name"), accountKey: form.get("accountKey"), role: form.get("role"), pin: form.get("pin") });
    setBusy(false);
    if (data) {
      setMessage("Account created. Share the account name and password with them directly. They can change the password once signed in.");
      formEl.reset();
    }
  }

  // The row's own role (the old "admin_registrar" is an admin), so giving
  // a login never quietly changes what the person is.
  const startingRole = (role: string) => role === "admin_registrar" ? "admin" : role === "coach" || role === "helper" || role === "admin" || (role === "ceo" && canManageCeo) ? role : "coach";

  return (
    <div className="team-manager">
      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p className="coach-manager-message" role="status">{message}</p>}

      <div className="team-manager-grid">
        {accounts.map((account) => {
          const missing = missingForLogin({ linked: true, hasEmail: Boolean(account.email), hasPin: true, active: account.active });
          const ceoLocked = account.role === "ceo" && !canManageCeo;
          return (
            <article className="team-manager-card" key={account.id}>
              <div>
                <span>{ROLE_LABEL[account.role]}{account.isOwner ? " · Owner" : ""}</span>
                <h2>{account.name}</h2>
                <p>Account name: {account.accountKey}</p>
              </div>
              <div className="team-manager-flags">
                <span className={account.active ? "flag-on" : "flag-off"}>{account.active ? "Active" : "Deactivated"}</span>
                <span className={account.pinChangedAt ? "flag-on" : "flag-off"} title={account.pinChangedAt ? `Changed ${new Date(account.pinChangedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : "Still on the password an admin set"}>
                  {account.pinChangedAt ? "Password changed ✓" : "Password not changed yet"}
                </span>
                {missing.filter((m) => m !== "Login switched off").map((m) => <span key={m} className="flag-missing">{m}</span>)}
                {(account.role === "admin" || account.role === "coach") && <span className={account.canViewMedical ? "flag-on" : "flag-off"}>{account.canViewMedical ? "Sees medical" : "No medical view"}</span>}
                {account.isOwner && <span className={ownerStates[account.id] === "granted" ? "flag-on" : "flag-off"}>{OWNER_FLAG[ownerStates[account.id] ?? ""] ?? "Marked as the owner"}</span>}
              </div>
              {/* The PortPass owner can't change a login's email: it decides who owns Futprep on PortPass. */}
              {canGiveLogins ? (
                <form className="team-manager-email" onSubmit={(event) => saveEmail(event, account)}>
                  <label><span>Email</span><input name="email" type="email" inputMode="email" autoCapitalize="none" maxLength={254} defaultValue={account.email ?? ""} placeholder="for reminders and requests" disabled={ceoLocked} /></label>
                  <button type="submit" disabled={ceoLocked}>Save</button>
                </form>
              ) : (
                <p className="team-manager-hint">Email: {account.email ?? "none yet"}</p>
              )}
              {(account.role === "admin" || account.role === "coach") && canSetMedical && (
                <label className="team-manager-switch">
                  <input type="checkbox" checked={account.canViewMedical} onChange={(event) => setMedical(account, event.target.checked)} />
                  <span>{account.role === "admin" ? "Can see children’s medical details" : "Sees children’s health notes on the roster"}</span>
                </label>
              )}
              <div className="team-manager-actions">
                <button
                  className={account.active ? "danger-action" : ""}
                  disabled={account.accountKey === currentAccountKey || ceoLocked}
                  title={account.accountKey === currentAccountKey ? "You can't deactivate your own account" : ceoLocked ? "Only the CEO login can change a CEO login" : undefined}
                  onClick={() => toggleActive(account)}
                >
                  {account.active ? "Deactivate" : "Reactivate"}
                </button>
                {account.role === "ceo" && account.active && (
                  <button type="button" className="team-owner-button" onClick={() => markOwner(account)}>{account.isOwner ? "Check owner access" : "Mark as the owner"}</button>
                )}
              </div>
              {account.role === "ceo" && account.active && (
                <p className="team-manager-hint">Marking asks for owner access: Futprep&rsquo;s owner dashboard on PortPass (/business/futprep), for the PortPass sign-in with the email above. A PortPass founder confirms it after checking with the person. PortPass doesn&rsquo;t make the sign-in or send an invite.</p>
              )}
            </article>
          );
        })}
      </div>

      {canGiveLogins && withoutLogin.length > 0 && (
        <section className="team-without-login" aria-labelledby="without-login-title">
          <span className="section-kicker">On the team, no login yet</span>
          <h2 id="without-login-title">Give a login.</h2>
          <p className="team-manager-hint">Give the person a login here rather than adding a new account, so each person keeps one row. Tell them the account name and the starting password in person; they change the password after their first sign-in.</p>
          <div className="team-manager-grid">
            {withoutLogin.map((person) => (
              <article className="team-manager-card" key={person.id}>
                <div><span>{person.role in ROLE_LABEL ? ROLE_LABEL[person.role as StaffAccount["role"]] : "Staff"}</span><h2>{person.name}</h2></div>
                <div className="team-manager-flags">
                  <span className="flag-missing">No password yet</span>
                  {!person.email && <span className="flag-missing">No email</span>}
                </div>
                <form className="team-login-form" onSubmit={(event) => giveLogin(event, person)}>
                  <label><span>Account name</span><input name="accountKey" placeholder="lowercase, no spaces" pattern="[a-z0-9_-]{3,40}" autoCapitalize="none" required /></label>
                  <label><span>Role</span>
                    <select name="role" defaultValue={startingRole(person.role)}>
                      <option value="admin">Admin</option>
                      <option value="coach">Coach</option>
                      {canManageCeo && <option value="ceo">CEO</option>}
                      <option value="helper">Helper</option>
                    </select>
                  </label>
                  <StartingPassword placeholder={`${STAFF_PASSWORD_MIN}+ characters`} />
                  <button type="submit" disabled={busy}>Give login</button>
                </form>
              </article>
            ))}
          </div>
        </section>
      )}

      {!canGiveLogins && <p className="team-manager-hint">Signed in as the PortPass owner: logins, passwords and the medical view are given by Futprep&rsquo;s CEO login.</p>}
      {canGiveLogins && <div className="team-admin-panels">
        <form className="team-admin-form" onSubmit={create}>
          <span className="section-kicker">New account</span>
          <h2>Add a staff account.</h2>
          <p className="team-manager-hint">For someone not on the team yet. If they&rsquo;re listed above, give them a login there instead.</p>
          <div className="team-form-two">
            <label><span>Name</span><input name="name" placeholder="Coach Alex" required /></label>
            <label><span>Account name</span><input name="accountKey" placeholder="lowercase, no spaces" pattern="[a-z0-9_-]{3,40}" required /></label>
          </div>
          <div className="team-form-two">
            <label><span>Role</span>
              <select name="role" required defaultValue="coach">
                <option value="admin">Admin: registrations, payments, team, schedules</option>
                <option value="coach">Coach: own sessions, inbox, days and pay</option>
                {canManageCeo && <option value="ceo">CEO: everything</option>}
                <option value="helper">Helper: the roster, read-only</option>
              </select>
            </label>
            <StartingPassword placeholder={`${STAFF_PASSWORD_MIN}+ characters, they change it after first sign-in`} />
          </div>
          <button className="primary-button" disabled={busy}>{busy ? "Creating…" : "Create account →"}</button>
        </form>
      </div>}
    </div>
  );
}

// The starting password a CEO or admin types for someone: hidden like any
// password, with Show to check it before handing it over (Security, 28 Dec).
function StartingPassword({ placeholder }: { placeholder: string }) {
  const [shown, setShown] = useState(false);
  return (
    <label><span>Starting password</span>
      <span style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
        <input name="pin" type={shown ? "text" : "password"} placeholder={placeholder} minLength={STAFF_PASSWORD_MIN} maxLength={STAFF_PASSWORD_MAX} autoComplete="new-password" required />
        <button type="button" className="auth-text-button" aria-pressed={shown} onClick={() => setShown((s) => !s)}>{shown ? "Hide" : "Show"}</button>
      </span>
    </label>
  );
}
