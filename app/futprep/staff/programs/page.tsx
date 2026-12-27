import { BrandLogo } from "@/app/_components/BrandLogo";
import Link from "next/link";
import { requireFutprepStaff } from "../../staff-auth";
import { canChangePrograms } from "@/lib/futprepRoles";
import { futprepOrganizationId, listFutprepPrograms, listFutprepSites } from "@/db/programs";
import { listProgrammeInterest, type ProgrammeInterestRow } from "@/db/programmeInterest";
import { AddProgramManager } from "./AddProgramManager";
import { StaffLogoutButton } from "../StaffLogoutButton";
import { FUTPREP_PORTPASS_PAGE } from "@/lib/futprepOffSite";

export const dynamic = "force-dynamic";

export default async function FutprepProgramsPage() {
  const role = await requireFutprepStaff(["admin", "coach", "ceo"], "/futprep/staff/programs");
  // The waitlist for programmes that aren't open yet (parents' names and
  // contacts, no child's details): the registration desk and the CEO only.
  const seesWaitlist = role === "admin" || role === "ceo";
  const [programs, sites, waitlist] = await Promise.all([
    listFutprepPrograms(),
    listFutprepSites().catch(() => []),
    seesWaitlist ? futprepOrganizationId().then(listProgrammeInterest).catch((): ProgrammeInterestRow[] => []) : Promise.resolve([] as ProgrammeInterestRow[]),
  ]);

  return (
    <main className="staff-workspace theme-night">
      <header className="staff-workspace-header">
        <div>
          <Link className="brand" href="/"><BrandLogo /></Link>
          <span className="staff-workspace-label">Futprep · Programs</span>
        </div>
        <nav>
          {role === "admin" && <Link href="/futprep/staff/admin">Registration desk</Link>}
          {role === "coach" && <Link href="/futprep/staff/coach">Coach workspace</Link>}
          {role === "ceo" && <Link href="/futprep/staff/ceo">CEO overview</Link>}
          {(role === "admin" || role === "ceo") && <Link href="/futprep/staff/locations">Locations</Link>}
          <a href={FUTPREP_PORTPASS_PAGE}>Parent view ↗</a>
          <StaffLogoutButton />
        </nav>
      </header>
      <section className="staff-workspace-content">
        <div className="staff-page-intro">
          <div><span className="section-kicker">Programs by site</span><h1>Programs.</h1></div>
          <p>Create a new class — a new age group, a new day, or a whole new location like Futprep Out East — and it shows up for parents on the registration page immediately, with sessions scheduled automatically for the term.</p>
        </div>
        <AddProgramManager initialPrograms={programs} sites={sites} canChange={canChangePrograms(role)} />
        {seesWaitlist && (
          <section className="detail-panel" aria-labelledby="programme-waitlist-title">
            <h2 id="programme-waitlist-title">Waitlist for programmes not open yet</h2>
            <p>Parents who pressed &ldquo;Join the waitlist&rdquo; on Futprep&apos;s PortPass page. Get in touch one by one when the programme opens; nothing was sent to them. Each entry is deleted 180 days after it was made.</p>
            {waitlist.length === 0 ? (
              <p>No one yet.</p>
            ) : (
              <div className="programme-waitlist-table">
                <table>
                  <thead><tr><th>Programme</th><th>Parent</th><th>Email</th><th>Phone</th><th>Joined</th></tr></thead>
                  <tbody>
                    {waitlist.map((row) => (
                      <tr key={row.id}>
                        <td>{row.programName}</td>
                        <td>{row.parentName}</td>
                        <td>{row.parentEmail ? <a href={`mailto:${row.parentEmail}`}>{row.parentEmail}</a> : "—"}</td>
                        <td>{row.parentPhone ? <a href={`tel:${row.parentPhone.replace(/[^+\d]/g, "")}`}>{row.parentPhone}</a> : "—"}</td>
                        <td>{new Date(row.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "America/Nassau" })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </section>
    </main>
  );
}
