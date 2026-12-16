import { BrandLogo } from "@/app/_components/BrandLogo";
import Link from "next/link";
import { getCoachDays } from "@/db/coaches";
import { listMyOpenTimes } from "@/db/coachOpenTimes";
import { listPrivateSessionPlaces } from "@/db/futprepLocations";
import { nassauToday } from "@/lib/futprepTerms";
import { requireFutprepStaff } from "../../staff-auth";
import { currentInboxViewer } from "../private-sessions/viewer";
import { StaffLogoutButton } from "../StaffLogoutButton";
import { MyTimesManager } from "./MyTimesManager";
import "../coaches.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "My times | Futprep staff",
  robots: { index: false, follow: false },
};

// My times (private sessions PR 1, 16 Dec 2026): the signed-in coach posts
// the times parents can pick on /futprep/book, and blocks one when they
// can't make it.
export default async function MyTimesPage() {
  await requireFutprepStaff(["coach", "admin", "ceo"], "/futprep/staff/my-times");
  const { viewer } = await currentInboxViewer();
  const today = nassauToday();
  const [days, times, places] = viewer.coachId !== null
    ? await Promise.all([getCoachDays(viewer.coachId), listMyOpenTimes(viewer.coachId, today), listPrivateSessionPlaces().then((rows) => rows.map((p) => ({ id: p.id, name: p.name }))).catch(() => [])])
    : [null, [], []];
  // My days counts Sunday as 7; the chips count it as 0.
  const workingDays = (days?.workingDays ?? []).map((d) => d % 7);

  return (
    <main className="staff-workspace theme-night">
      <header className="staff-workspace-header">
        <div><Link className="brand" href="/"><BrandLogo /></Link><span className="staff-workspace-label">Futprep · My times</span></div>
        <nav>
          <Link href="/futprep/staff/private-sessions">Private sessions</Link>
          <Link href="/futprep/staff/my-days">My days</Link>
          <StaffLogoutButton />
        </nav>
      </header>
      <section className="staff-workspace-content">
        <div className="staff-page-intro">
          <div><span className="section-kicker">{days ? days.name : "Your times"}</span><h1>My times.</h1></div>
          <p>The times parents can pick when they book you. Choose the days and start times, the dates, and where. Tap a time later to block it.</p>
        </div>
        {days ? (
          <MyTimesManager initial={times} places={places} workingDays={workingDays} daysAway={days.daysAway} today={today} />
        ) : (
          <div className="dashboard-empty">
            <h3>Your login isn&rsquo;t linked to a coach profile yet.</h3>
            <p>Ask Alex to link it on Coach pay. Then your times are set here.</p>
          </div>
        )}
      </section>
    </main>
  );
}
