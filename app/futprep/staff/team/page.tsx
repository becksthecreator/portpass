import { BrandLogo } from "@/app/_components/BrandLogo";
import Link from "next/link";
import { requireFutprepStaff } from "../../staff-auth";
import { listAllCoachProfiles } from "@/db/coaches";
import { CoachTeamManager } from "./CoachTeamManager";
import { StaffInvites } from "../accounts/StaffInvites";
import { staffInviteLists } from "@/db/staffInvites";
import { isFutprepOwnerSession } from "../../staff-auth";
import { StaffLogoutButton } from "../StaffLogoutButton";
import "../../coaches/booking-days.css";
import "../coaches.css";
import { FUTPREP_PORTPASS_PAGE } from "@/lib/futprepOffSite";

export const dynamic="force-dynamic";

export default async function FutprepTeamPage(){
  const role=await requireFutprepStaff(["admin","ceo"],"/futprep/staff/team");
  const [{schemaReady,coaches},invites,portpassOwner]=await Promise.all([listAllCoachProfiles({withLogin:true}),staffInviteLists(),isFutprepOwnerSession()]);
  return <main className="staff-workspace theme-night">
    <header className="staff-workspace-header">
      <div><Link className="brand" href="/"><BrandLogo /></Link><span className="staff-workspace-label">Futprep · Team management</span></div>
      <nav><Link href="/futprep/staff/private-sessions">Private sessions</Link><Link href="/futprep/staff/accounts">Staff accounts</Link>{role==="ceo"&&<Link href="/futprep/staff/ceo">CEO overview</Link>}<a href={FUTPREP_PORTPASS_PAGE}>Public team ↗</a><StaffLogoutButton /></nav>
    </header>
    <section className="staff-workspace-content">
      <div className="staff-page-intro"><div><span className="section-kicker">{role==="ceo"?"CEO":"Admin"} · team control</span><h1>Futprep team.</h1></div><p>Add, hide, unhide, update, or retire team profiles. Public-facing bios, licenses, playing history, videos and testimonials live here so the same information can later power marketing assets.</p></div>
      {!schemaReady && <div className="staff-migration-warning"><strong>One database step remains.</strong><span>Run supabase/migrations/202609030001_futprep_coaches_private_sessions.sql before saving team changes or bookings.</span></div>}
      {invites.pending.length>0 && <StaffInvites initial={invites} canInvite={!portpassOwner} pendingOnly />}
      <CoachTeamManager initialCoaches={coaches} schemaReady={schemaReady} />
    </section>
  </main>;
}
