"use client";

import { FormEvent, useState } from "react";

type OpenInvite = { id: number; name: string; role: "coach" | "helper"; createdAt: string; expiresAt: string };
type PendingInvite = { id: number; name: string; role: "coach" | "helper"; usedAt: string; accountKey: string | null; displayName: string | null; positionTitle: string | null; bio: string | null };
type Lists = { open: OpenInvite[]; pending: PendingInvite[]; maxOpen: number };

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "America/Nassau" });

// Staff invite links (migration 202610280027). Make a link for one coach or
// helper, copy it and pass it on by hand; it works once, for 48 hours. The
// person makes their own login and profile, which stay off until approved
// here. canInvite is false for the PortPass owner, who never gives logins.
export function StaffInvites({ initial, canInvite, pendingOnly = false }: { initial: Lists; canInvite: boolean; pendingOnly?: boolean }) {
  const [lists, setLists] = useState<Lists>(initial);
  const [name, setName] = useState("");
  const [role, setRole] = useState<"coach" | "helper">("coach");
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(body: Record<string, unknown>): Promise<(Lists & { link?: string }) | null> {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/futprep/staff/invites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = (await res.json().catch(() => ({}))) as Lists & { link?: string; error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not save that. Try again.");
        return null;
      }
      setLists({ open: data.open, pending: data.pending, maxOpen: data.maxOpen });
      return data;
    } finally {
      setBusy(false);
    }
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    const data = await send({ action: "create", name, role });
    if (data?.link) {
      setLink({ name, url: data.link });
      setCopied(false);
      setName("");
      setRole("coach");
    }
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="staff-invites">
      {error && <p className="form-error" role="alert">{error}</p>}

      <section className="staff-invites-block" aria-labelledby="staff-pending-title">
        <h2 id="staff-pending-title">Waiting for approval</h2>
        {lists.pending.length === 0 ? (
          <p className="staff-invites-empty">Nobody is waiting.</p>
        ) : (
          <>
            <p>Check with the person, face to face or on a call, that this is them before you approve. Approving switches their login on and shows their profile on Futprep&rsquo;s page.</p>
            <ul className="staff-invites-list">
              {lists.pending.map((invite) => (
                <li key={invite.id}>
                  <div>
                    <b>{invite.displayName ?? invite.name}</b> · {invite.positionTitle ?? (invite.role === "helper" ? "Helper" : "Coach")}
                    <small>Invited as {invite.name}, {invite.role}. Account name {invite.accountKey ?? "—"}. Joined {when(invite.usedAt)}.</small>
                    {invite.bio && <p className="staff-invites-bio">{invite.bio}</p>}
                  </div>
                  <div className="staff-invites-actions">
                    {canInvite && <button className="primary-button" type="button" disabled={busy} onClick={() => void send({ action: "approve", id: invite.id })}>Approve</button>}
                    <button className="secondary-button" type="button" disabled={busy} onClick={() => void send({ action: "reject", id: invite.id })}>Reject</button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {!pendingOnly && (
        <section className="staff-invites-block" aria-labelledby="staff-invite-title">
          <h2 id="staff-invite-title">Invite a coach</h2>
          {canInvite ? (
            <>
              <p>The link works once, for 48 hours. Send it yourself, to that one person. They choose their account name and password and write their profile, and nothing goes live until you approve it here. You add their photo on Team profiles.</p>
              <form className="staff-invites-form" onSubmit={create}>
                <label><span>Their name</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required /></label>
                <label><span>Role</span>
                  <select value={role} onChange={(e) => setRole(e.target.value === "helper" ? "helper" : "coach")}>
                    <option value="coach">Coach</option>
                    <option value="helper">Helper</option>
                  </select>
                </label>
                <button className="primary-button" type="submit" disabled={busy || lists.open.length >= lists.maxOpen}>Make the link</button>
              </form>
              {lists.open.length >= lists.maxOpen && <p className="staff-invites-empty">There are already {lists.maxOpen} open invites. Revoke one first.</p>}
              {link && (
                <div className="staff-invites-link" role="status">
                  <p>The link for <b>{link.name}</b>. It is shown this once: copy it now.</p>
                  <input readOnly value={link.url} aria-label={`Invite link for ${link.name}`} onFocus={(e) => e.currentTarget.select()} />
                  <button className="secondary-button" type="button" onClick={() => void copy()}>{copied ? "Copied ✓" : "Copy"}</button>
                </div>
              )}
            </>
          ) : (
            <p>Signed in as the PortPass owner, you can&rsquo;t invite staff. Futprep&rsquo;s CEO or an admin does.</p>
          )}

          <h3>Open invites</h3>
          {lists.open.length === 0 ? (
            <p className="staff-invites-empty">None.</p>
          ) : (
            <ul className="staff-invites-list">
              {lists.open.map((invite) => (
                <li key={invite.id}>
                  <div><b>{invite.name}</b> · {invite.role}<small>Made {when(invite.createdAt)}. Works until {when(invite.expiresAt)}.</small></div>
                  <div className="staff-invites-actions">
                    <button className="secondary-button" type="button" disabled={busy} onClick={() => void send({ action: "revoke", id: invite.id })}>Revoke</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
