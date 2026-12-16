import { getSupabaseAdmin } from "@/db/supabase";
import { getAdminOverview } from "@/db/adminStats";
import { countMessageProblems } from "@/db/adminHealth";
import Link from "next/link";
import { DATABASE_CHECK_LABEL, databaseChecks, getBackupHeartbeat, listSiteErrors } from "@/db/adminHealth";
import { requireAdmin } from "@/lib/auth/admin";
import { backupState, deploymentInfo } from "@/lib/adminHealth";
import { AdminShell } from "../_components/AdminShell";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Health | PortPass admin",
  robots: { index: false, follow: false },
};

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-BS", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "America/Nassau" });
}

// A section that can't be read says so and leaves the rest of the page up.
async function attempt<T>(what: string, run: () => Promise<T>): Promise<T | null> {
  try {
    return await run();
  } catch (error) {
    console.error(`admin health: ${what}`, error instanceof Error ? error.message : "");
    return null;
  }
}

// Health (brief 08, 1.1): what is running, what failed on the server in
// the last month, when the database was last backed up, and the database's
// own safety checks. No error message and no customer detail is kept or
// shown: an error is a route, a kind and a digest to look up in the host's
// logs.
export default async function AdminHealthPage() {
  const session = await requireAdmin("/admin/health");
  // The heartbeat is null when no backup has ever reported in, so a failed
  // read is kept apart as undefined.
  const [errors, heartbeat, checks] = await Promise.all([
    attempt("site errors", () => listSiteErrors()),
    getBackupHeartbeat().catch((error) => {
      console.error("admin health: backup heartbeat", error instanceof Error ? error.message : "");
      return undefined;
    }),
    attempt("database checks", () => databaseChecks()),
  ]);
  const now = Date.now();
  const since = new Date(now - 7 * 86400000).toISOString();
  async function total(status: "sent" | "delivered" | "skipped") {
    let q = getSupabaseAdmin().from("message_log").select("id", { count: "exact", head: true }).eq("status", status).gte("created_at", since);
    if (status === "sent") q = q.lt("created_at", new Date(now - 900000).toISOString());
    const { count, error } = await q;
    if (error || count == null) throw new Error("Count unavailable");
    return count;
  }
  const [pending, delivered, problems, skipped, overview] = await Promise.all([
    attempt("pending", () => total("sent")), attempt("delivered", () => total("delivered")),
    attempt("delivery problems", () => countMessageProblems(since)), attempt("skipped", () => total("skipped")),
    attempt("activity", () => getAdminOverview()),
  ]);
  const deployment = deploymentInfo();
  const backedUp = backupState(heartbeat, new Date());

  return (
    <AdminShell session={session} current="/admin" title="System health" lede="What is running, what has failed, and whether the backups and the database's safety checks are in order." actions={<Link className="admin-bar-link" href="/admin">Overview</Link>}>
      <h2>Email delivery · last 7 days</h2>
      <p>Updated {when(new Date(now).toISOString())} Nassau time · <Link href="/admin/health">Refresh</Link></p>
      <dl className="admin-facts">
        <div><dt>Delivered</dt><dd>{delivered ?? "Unknown"}</dd></div>
        <div><dt>Unconfirmed after 15 minutes</dt><dd>{pending ?? "Unknown"}</dd></div>
        <div><dt>Failed, bounced or spam</dt><dd>{problems ?? "Unknown"}</dd></div>
        <div><dt>Skipped</dt><dd>{skipped ?? "Unknown"}</dd></div>
      </dl>
      {!process.env.RESEND_WEBHOOK_SECRET?.trim() && <p role="alert">Delivery verification is unconfigured.</p>}
      {!!pending && <p role="alert">Check Resend delivery events before resending. An unconfirmed email may have arrived.</p>}
      <p><Link href="/admin/messages">Review messages</Link> · <Link href="/admin/messages?status=problems">Delivery problems</Link></p>
      <h2>Futprep · this week</h2>
      <p><Link href="/admin/bookings">Registrations</Link> {overview?.thisWeek.registrations ?? "Unknown"} · <Link href="/admin/payments">Payments recorded</Link> {overview?.thisWeek.paymentsCount ?? "Unknown"}</p>
      <h2>Infrastructure</h2>
      {!process.env.BACKUP_HEARTBEAT_SECRET?.trim() && <p role="alert">Backup reporting is unconfigured. Verify the latest backup directly.</p>}
      <p>Application errors exclude some hosting and scheduled job failures. <a href="https://vercel.com/port-pass/portpass/logs">Check Vercel logs</a></p>
      <dl className="admin-facts">
        <div><dt>Running now</dt><dd>{deployment.commit ? <>Version <code>{deployment.commit}</code></> : "This copy doesn't say which version it is"}{deployment.environment ? ` · ${deployment.environment}` : ""}</dd></div>
        <div><dt>Last database backup</dt><dd>{backedUp.state === "unknown" || !backedUp.at ? (backedUp.state === "never" ? "No backup has reported in yet" : "Could not be read") : <>{when(backedUp.at)}{backedUp.state === "failed" ? " · it failed" : backedUp.state === "late" ? " · more than 36 hours ago" : ""}</>}</dd></div>
        {checks === null ? (
          <div><dt>Database checks</dt><dd>Could not be run</dd></div>
        ) : (
          checks.map((check) => (
            <div key={check.name}><dt>{DATABASE_CHECK_LABEL[check.name] ?? check.name}</dt><dd>{check.problems === 0 ? "None" : <strong className="admin-owing">{check.problems}</strong>}</dd></div>
          ))
        )}
      </dl>

      <section className="admin-group" aria-labelledby="health-errors">
        <h2 id="health-errors">Server errors, last 30 days</h2>
        {errors === null ? (
          <p className="admin-empty">Could not load the errors. Refresh to try again.</p>
        ) : errors.length === 0 ? (
          <p className="admin-empty">None recorded.</p>
        ) : (
          <>
            <p className="admin-form-note">The newest {errors.length}. Search the host&rsquo;s logs for the digest to see the full error. Addresses and error messages are not kept here.</p>
            <table className="admin-table">
              <thead><tr><th>When</th><th>Page or route</th><th>Kind</th><th>Digest</th></tr></thead>
              <tbody>
                {errors.map((error) => (
                  <tr key={error.id}>
                    <td data-label="When">{when(error.createdAt)}</td>
                    <td data-label="Page or route"><code>{error.route}</code>{error.routeType ? ` · ${error.routeType}` : ""}</td>
                    <td data-label="Kind">{error.errorName || "Error"}</td>
                    <td data-label="Digest">{error.digest ? <code>{error.digest}</code> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>
    </AdminShell>
  );
}
