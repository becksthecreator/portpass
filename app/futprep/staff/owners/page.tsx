import { BrandLogo } from "@/app/_components/BrandLogo";
import Link from "next/link";
import { requireFutprepStaff } from "../../staff-auth";
import { listFutprepStaffRegistrations, listFutprepStaffSessions } from "@/db/staff";
import { listPrivateSessionRequests } from "@/db/coaches";
import { listFutprepLocations } from "@/db/futprepLocations";
import { listFutprepProgramPlaces } from "@/db/futprepOwners";
import { buildOwnersView } from "@/lib/futprepOwners";
import { nassauToday } from "@/lib/futprepTerms";
import { StaffLogoutButton } from "../StaffLogoutButton";
import "./owners.css";

export const dynamic = "force-dynamic";

// The Owners page (HQ for Bex, 16 Dec 2026): read-only, for the CEO and
// admin logins. It has no buttons that change anything, and no health,
// emergency or contact detail (CLAUDE.md rule 3).

function money(cents: number) {
  return new Intl.NumberFormat("en-BS", { style: "currency", currency: "BSD", minimumFractionDigits: 0 }).format(cents / 100);
}

function dayLabel(date: string) {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

export default async function FutprepOwnersPage({ searchParams }: { searchParams: Promise<{ place?: string }> }) {
  const role = await requireFutprepStaff(["ceo", "admin"], "/futprep/staff/owners");
  const { place } = await searchParams;

  const [registrations, sessions, privates, locations, programPlaces] = await Promise.all([
    listFutprepStaffRegistrations(),
    listFutprepStaffSessions(),
    listPrivateSessionRequests(),
    listFutprepLocations(),
    listFutprepProgramPlaces(),
  ]);
  const today = nassauToday();
  const places = locations.filter((l) => l.active);
  const chosen = places.find((l) => String(l.id) === place) ?? null;
  const view = buildOwnersView({
    today,
    registrations,
    sessions,
    privates: privates.requests,
    programPlaces,
    locationId: chosen?.id ?? null,
  });
  const weekHasAnything = view.week.some((d) => d.classes.length || d.privates.length);

  return (
    <main className="staff-workspace theme-night owners-page">
      <header className="staff-workspace-header">
        <div>
          <Link className="brand" href="/"><BrandLogo /></Link>
          <span className="staff-workspace-label">Futprep · Owners</span>
        </div>
        <nav>
          {role === "ceo" && <Link href="/futprep/staff/ceo">CEO overview</Link>}
          <Link href="/futprep/staff/admin">Registration desk</Link>
          <Link href="/futprep/staff/private-sessions">Private sessions</Link>
          <StaffLogoutButton />
        </nav>
      </header>

      <section className="staff-workspace-content">
        <div className="staff-page-intro">
          <div><span className="section-kicker">For the owners</span><h1>Who&apos;s in, who&apos;s paid, who&apos;s coming.</h1></div>
          <p>Read-only. Changes are made on the registration desk and in private sessions.</p>
        </div>

        <nav className="owners-places" aria-label="Place">
          <Link href="/futprep/staff/owners" aria-current={chosen ? undefined : "page"}>All places</Link>
          {places.map((l) => (
            <Link key={l.id} href={`/futprep/staff/owners?place=${l.id}`} aria-current={chosen?.id === l.id ? "page" : undefined}>{l.name}</Link>
          ))}
        </nav>

        <div className="ceo-summary-grid owners-totals">
          <article><span>Registered</span><strong>{view.totals.registered}</strong><small>Live terms</small></article>
          <article><span>Paid in full</span><strong>{view.totals.paid}</strong><small>Registrations</small></article>
          <article><span>Owes</span><strong>{view.totals.owing}</strong><small>{money(view.totals.owedCents)} outstanding</small></article>
          <article><span>Requests waiting</span><strong>{view.waitingRequests}</strong><small>Private sessions to answer</small></article>
        </div>

        <section className="ceo-panel" aria-labelledby="owners-week">
          <div className="ceo-panel-head">
            <div><span className="section-kicker">{dayLabel(view.weekStart)} to {dayLabel(view.weekEnd)}</span><h2 id="owners-week">This week.</h2></div>
          </div>
          {!weekHasAnything && <p className="owners-empty">Nothing on this week{chosen ? ` at ${chosen.name}` : ""}.</p>}
          <ol className="owners-week">
            {view.week.filter((d) => d.classes.length || d.privates.length).map((d) => (
              <li key={d.date} aria-current={d.date === today ? "date" : undefined}>
                <h3>{dayLabel(d.date)}{d.date === today ? " · today" : ""}</h3>
                <ul>
                  {d.classes.map((c) => (
                    <li key={c.key}><span className="owners-time">{c.time}</span><span><strong>{c.program}</strong>{c.taster ? " · taster" : ""}<small>{c.place}</small></span><span className="owners-count">{c.expected} expected</span></li>
                  ))}
                  {d.privates.map((p) => (
                    <li key={p.key}><span className="owners-time">{p.time}</span><span><strong>Private · {p.minutes} min</strong><small>{p.child} with {p.coach} · {p.place}</small></span><span className="owners-count">1:1</span></li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </section>

        <section className="ceo-panel" aria-labelledby="owners-programmes">
          <div className="ceo-panel-head">
            <div><span className="section-kicker">By programme and place</span><h2 id="owners-programmes">Registered.</h2></div>
          </div>
          {view.programmes.length === 0 && <p className="owners-empty">No registrations{chosen ? ` at ${chosen.name}` : ""} yet.</p>}
          <div className="owners-table" role="table" aria-label="Registered by programme and place">
            {view.programmes.length > 0 && (
              <div role="row" className="owners-row owners-row-head">
                <span role="columnheader">Programme</span><span role="columnheader">Registered</span><span role="columnheader">Paid</span><span role="columnheader">Owes</span>
              </div>
            )}
            {view.programmes.map((p) => (
              <div role="row" className="owners-row" key={p.key}>
                <span role="cell"><strong>{p.program}</strong><small>{[p.term, p.place].filter(Boolean).join(" · ")}{p.trials ? ` · ${p.trials} on trial` : ""}</small></span>
                <span role="cell">{p.registered}</span>
                <span role="cell">{p.paid}</span>
                <span role="cell">{p.owing ? `${p.owing} owe · ${money(p.owedCents)}` : "None"}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="ceo-panel" aria-labelledby="owners-owes">
          <div className="ceo-panel-head">
            <div><span className="section-kicker">Cash and bank transfer</span><h2 id="owners-owes">Still to pay.</h2></div>
            <Link href="/futprep/staff/admin">Registration desk →</Link>
          </div>
          {view.owes.length === 0 && <p className="owners-empty">Everyone is paid up{chosen ? ` at ${chosen.name}` : ""}.</p>}
          <ul className="owners-owes">
            {view.owes.map((o) => (
              <li key={o.key}><span><strong>{o.child}</strong><small>{o.what} · {o.place}</small></span><span className="owners-count">{money(o.balanceCents)}</span></li>
            ))}
          </ul>
        </section>
      </section>
    </main>
  );
}
