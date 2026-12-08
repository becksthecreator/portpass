import { BrandLogo } from "@/app/_components/BrandLogo";
import Link from "next/link";
import { requireFutprepStaff } from "../../staff-auth";
import { canChangePrograms } from "@/lib/futprepRoles";
import { listFutprepPrograms, listFutprepSites } from "@/db/programs";
import { AddProgramManager } from "./AddProgramManager";
import { StaffLogoutButton } from "../StaffLogoutButton";
import { FUTPREP_PORTPASS_PAGE } from "@/lib/futprepOffSite";

export const dynamic = "force-dynamic";

export default async function FutprepProgramsPage() {
  const role = await requireFutprepStaff(["admin", "coach", "ceo"], "/futprep/staff/programs");
  const [programs, sites] = await Promise.all([listFutprepPrograms(), listFutprepSites().catch(() => [])]);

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
      </section>
    </main>
  );
}
