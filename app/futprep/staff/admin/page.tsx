import { BrandLogo } from "@/app/_components/BrandLogo";
import Link from "next/link";
import { requireFutprepStaff } from "../../staff-auth";
import { listFutprepStaffRegistrations, getFutprepMoneySummary } from "@/db/staff";
import { AdminRegistrationManager } from "./AdminRegistrationManager";
import { AddRegistrationForm, type StaffClassOption } from "./AddRegistrationForm";
import { listFutprepOffers } from "@/db/registrations";
import { offerHeadline } from "@/lib/futprepTerms";
import { MoneySummary } from "./MoneySummary";
import { StaffLogoutButton } from "../StaffLogoutButton";
import { FUTPREP_PORTPASS_PAGE } from "@/lib/futprepOffSite";

export const dynamic = "force-dynamic";

export default async function FutprepStaffAdminPage() {
  const role = await requireFutprepStaff(["admin","ceo"], "/futprep/staff/admin");
  // The desk list is read once and the money strip is summed from it.
  const registrations = await listFutprepStaffRegistrations();
  const [moneySummary, offers] = await Promise.all([
    getFutprepMoneySummary(registrations),
    // Every active term that has not finished, open to parents or not
    // (brief 27, A): staff add late joiners and next-term families by hand.
    listFutprepOffers({ staffDesk: true }).catch(() => []),
  ]);

  return (
    <main className="staff-workspace theme-night">
      <header className="staff-workspace-header">
        <div>
          <Link className="brand" href="/"><BrandLogo /></Link>
          <span className="staff-workspace-label">Futprep · Registration desk</span>
        </div>
        <nav>
          {role==="ceo" && <Link href="/futprep/staff/ceo">CEO overview</Link>}
          <Link href="/futprep/staff/owners">Owners</Link>
          <Link href="/futprep/staff/payments">Payments</Link>
          <Link href="/futprep/staff/private-sessions">Private sessions</Link>
          <Link href="/futprep/staff/programs">Programs</Link>
          <Link href="/futprep/staff/ops">Operating map</Link>
          <Link href="/futprep/staff/locations">Locations</Link>
          <Link href="/futprep/staff/contracts">Contracts</Link>
          <Link href="/futprep/staff/pay">Coach pay</Link>
          <Link href="/futprep/staff/accounts">Staff accounts</Link>
          <a href={FUTPREP_PORTPASS_PAGE}>Parent view ↗</a>
          <StaffLogoutButton />
        </nav>
      </header>
      <section className="staff-workspace-content">
        <div className="staff-page-intro">
          <div><span className="section-kicker">Registrations & payments</span><h1>Registration desk.</h1></div>
          <p>Send parents the registration link, confirm children, and keep payment status current. Coaches see those updates automatically in their own areas.</p>
        </div>
        <MoneySummary summary={moneySummary} />
        <p className="coach-export"><a className="secondary-button" href="/futprep/staff/import">Import families from TeamSnap →</a></p>
        {/* The list carries no health, emergency or pickup detail (rule 3);
            the child's own record shows them, one child at a time. */}
        <AdminRegistrationManager initialRegistrations={registrations} />
        <div className="team-admin-panels">
          <AddRegistrationForm options={offers.map((offer): StaffClassOption => ({ key: `${offer.programId}:${offer.termId}`, programSlug: offer.slug, termId: offer.termId, label: `${offerHeadline(offer)} (ages ${offer.ageLabel})` }))} />
        </div>
      </section>
    </main>
  );
}
