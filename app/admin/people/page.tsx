import { listAdminPeople, listOpenInvites, listStaffPinStatus } from "@/db/adminPeople";
import { futprepOwnerRequest } from "@/db/futprepOwner";
import { requireAdmin } from "@/lib/auth/admin";
import { formatPhoneDisplay } from "@/lib/phone";
import { AdminShell } from "../_components/AdminShell";
import { FutprepOwnerGrant } from "./FutprepOwnerGrant";
import { MembershipControl, ResendInvite, SignOutEverywhere } from "./PeopleActions";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "People | PortPass admin",
  robots: { index: false, follow: false },
};

function when(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString("en-BS", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Nassau" }) : "never";
}

function day(iso: string): string {
  return new Date(iso).toLocaleDateString("en-BS", { dateStyle: "medium", timeZone: "America/Nassau" });
}

// All accounts (brief 08, 1.5): name, email/phone, last seen, memberships
// and roles. From here a founder can change a person's role in a business,
// remove their access, sign them out everywhere and send an invitation
// again. Below: invitations not yet accepted, and staff PIN logins.
// A list that could not be read says so; it never looks like "none".
const failed = (what: string) => (error: unknown) => {
  console.error(`admin people: could not load ${what}`, error instanceof Error ? error.message : "");
  return null;
};

export default async function AdminPeoplePage() {
  const session = await requireAdmin("/admin/people");
  const [people, invites, pins, futprepOwner] = await Promise.all([
    listAdminPeople(),
    listOpenInvites().catch(failed("invitations")),
    listStaffPinStatus().catch(failed("staff logins")),
    futprepOwnerRequest().catch((error: unknown) => (failed("Futprep's owner mark")(error), undefined)),
  ]);
  const isFounder = session.platformRole === "platform_owner";

  return (
    <AdminShell session={session} current="/admin/people" title="People & access" lede={`${people.length} account${people.length === 1 ? "" : "s"}. Every change here is logged.`} actions={<a className="admin-bar-link" href="/api/admin/promotions/export">Offers by email: who said yes (CSV)</a>}>
      {people.length === 0 ? (
        <p className="admin-empty">Nobody has signed in yet. Once PLATFORM_OWNER_EMAILS is set in Vercel, the founders&rsquo; first sign-in makes them platform owners.</p>
      ) : (
        <table className="admin-table">
          <thead><tr><th>Person</th><th>Contact</th><th>Platform role</th><th>Businesses</th><th>Last seen</th><th>Joined</th><th>Access</th></tr></thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.userId}>
                <td data-label="Person"><strong>{p.fullName}</strong></td>
                <td data-label="Contact">{p.email ?? "—"}{p.phoneE164 ? <><br /><small>{formatPhoneDisplay(p.phoneE164)}</small></> : null}</td>
                <td data-label="Platform role">{p.platformRole ? <span className="admin-pill live">{p.platformRole.replace("platform_", "")}</span> : "—"}</td>
                <td data-label="Businesses">
                  {p.memberships.length
                    ? p.memberships.map((m) => <MembershipControl key={m.organizationId} userId={p.userId} personName={p.fullName} organizationId={m.organizationId} organizationName={m.organizationName} role={m.role} />)
                    : "—"}
                </td>
                <td data-label="Last seen">{when(p.lastSeenAt)}</td>
                <td data-label="Joined">{when(p.createdAt)}</td>
                <td data-label="Access"><SignOutEverywhere userId={p.userId} personName={p.fullName} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <section className="admin-group" aria-labelledby="invites">
        <h2 id="invites">Invitations not yet accepted</h2>
        {invites === null ? (
          <p className="admin-empty">Could not load invitations. Refresh to try again.</p>
        ) : invites.length === 0 ? (
          <p className="admin-empty">None waiting.</p>
        ) : (
          <table className="admin-table">
            <thead><tr><th>Email</th><th>Business</th><th>Role</th><th>Sent</th><th>Expires</th><th>Send again</th></tr></thead>
            <tbody>
              {invites.map((invite) => (
                <tr key={invite.id}>
                  <td data-label="Email">{invite.email}</td>
                  <td data-label="Business">{invite.organizationName}</td>
                  <td data-label="Role">{invite.role.replace("org_", "")}</td>
                  <td data-label="Sent">{day(invite.createdAt)}</td>
                  <td data-label="Expires">{new Date(invite.expiresAt).getTime() < Date.now() ? <span className="admin-pill rejected">expired</span> : day(invite.expiresAt)}</td>
                  <td data-label="Send again"><ResendInvite inviteId={invite.id} email={invite.email} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="admin-group" aria-labelledby="futprep-owner">
        <h2 id="futprep-owner">Futprep owner access</h2>
        <p className="admin-lede">Futprep&rsquo;s staff mark their CEO login as the owner in Staff accounts. That only asks: a founder gives the owner access here, after checking with the person. It is taken back by itself if the mark moves, the login is switched off or its email changes.</p>
        {futprepOwner === undefined || futprepOwner === null ? (
          <p className="admin-empty">{futprepOwner === null ? "No staff login is marked as the owner." : "Could not load Futprep's owner mark. Refresh to try again."}</p>
        ) : (
          <table className="admin-table">
            <thead><tr><th>Staff login</th><th>Email</th><th>Where it stands</th><th>Access</th></tr></thead>
            <tbody>
              <tr>
                <td data-label="Staff login"><strong>{futprepOwner.name}</strong>{futprepOwner.loginActive ? null : <><br /><span className="admin-pill rejected">switched off</span></>}</td>
                <td data-label="Email">{futprepOwner.email ?? "—"}</td>
                <td data-label="Where it stands">
                  {futprepOwner.state === "granted" ? <span className="admin-pill live">owner access given</span>
                    : futprepOwner.state === "waiting_for_founder" ? <span className="admin-pill submitted">waiting for a founder</span>
                    : futprepOwner.state === "needs_sign_in" ? "No PortPass sign-in with this email yet"
                    : "No email on the staff login yet"}
                </td>
                <td data-label="Access">
                  {futprepOwner.state === "waiting_for_founder" && futprepOwner.loginActive
                    ? isFounder && futprepOwner.email ? <FutprepOwnerGrant staffId={futprepOwner.staffId} name={futprepOwner.name} email={futprepOwner.email} /> : "A founder gives this."
                    : "—"}
                </td>
              </tr>
            </tbody>
          </table>
        )}
      </section>

      <section className="admin-group" aria-labelledby="pins">
        <h2 id="pins">Staff PIN logins</h2>
        {pins === null ? (
          <p className="admin-empty">Could not load staff logins. Refresh to try again.</p>
        ) : pins.length === 0 ? (
          <p className="admin-empty">No staff PIN logins.</p>
        ) : (
          <table className="admin-table">
            <thead><tr><th>Business</th><th>Name</th><th>Role</th><th>Login</th><th>PIN</th></tr></thead>
            <tbody>
              {pins.map((pin, i) => (
                <tr key={`${pin.organizationName}-${pin.name}-${i}`}>
                  <td data-label="Business">{pin.organizationName}</td>
                  <td data-label="Name">{pin.name}</td>
                  <td data-label="Role">{pin.role}</td>
                  <td data-label="Login">{pin.active ? "Active" : <span className="admin-pill rejected">switched off</span>}</td>
                  <td data-label="PIN">{pin.pinChanged ? "Changed ✓" : <span className="admin-pill submitted">not changed yet</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </AdminShell>
  );
}
