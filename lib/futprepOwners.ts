import { clockMinutes } from "./coachPay";

// The Owners page (/futprep/staff/owners, HQ for Bex, 16 Dec 2026): one
// read-only view for Futprep's CEO and admin logins. It shows who is
// registered per programme and place, who has paid and who owes, and who to
// expect this week.
//
// It works only from list rows that carry no health, emergency or pickup
// detail (CLAUDE.md rule 3). A child appears by name only: on the owes list
// with the balance, and on a private session with the time. No parent
// contact is passed in.

export type OwnerRegistration = {
  program_slug: string;
  program_name: string;
  term_id: number;
  child_name: string;
  registration_status: string;
  payment_status: string;
  amount_due_cents: number;
  paid_cents: number;
};

export type OwnerSession = {
  id: number;
  program_slug: string;
  program_name: string;
  term_id: number;
  term_name: string;
  session_date: string;
  start_time: string;
  location: string;
  status: string;
  registered: number;
  is_taster: boolean;
};

export type OwnerPrivateSession = {
  id: number;
  requested_date: string;
  requested_start_time: string;
  duration_minutes: number;
  status: string;
  child_name: string;
  assigned_coach_name: string | null;
  preferred_coach_name: string | null;
  location_id?: number | null;
  location_name?: string | null;
  location_preference: string;
  payment_status: string;
  price_cents: number | null;
  paid_cents: number;
};

export type OwnerProgramPlace = { slug: string; locationId: number | null; locationName: string | null };

export type OwnersView = {
  weekStart: string;
  weekEnd: string;
  totals: { registered: number; paid: number; owing: number; owedCents: number };
  programmes: Array<{ key: string; program: string; term: string; place: string; registered: number; trials: number; paid: number; owing: number; owedCents: number }>;
  owes: Array<{ key: string; child: string; what: string; place: string; balanceCents: number }>;
  week: Array<{
    date: string;
    classes: Array<{ key: string; program: string; time: string; place: string; expected: number; taster: boolean }>;
    privates: Array<{ key: string; time: string; minutes: number; child: string; coach: string; place: string }>;
  }>;
  waitingRequests: number;
};

const REGISTERED = new Set(["confirmed", "pending", "pending_details"]);
const PAID_UP = new Set(["paid", "waived"]);
const BOOKED = new Set(["accepted", "completed"]);
const NO_PLACE = "No place set";

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Monday to Sunday around `today` (a Nassau date, YYYY-MM-DD).
export function weekAround(today: string): { start: string; end: string } {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  const start = addDays(today, -((weekday + 6) % 7));
  return { start, end: addDays(start, 6) };
}

// "10:00 AM", "16:00" or "16:00:00" (a time column) all sort by the clock.
function minutesOf(time: string): number {
  return clockMinutes(time) ?? clockMinutes(time.replace(/^(\d{1,2}:\d{2}):\d{2}$/, "$1")) ?? 24 * 60;
}

function byTime(a: string, b: string): number {
  return minutesOf(a) - minutesOf(b);
}

function balance(dueCents: number, paidCents: number): number {
  return Math.max(0, dueCents - paidCents);
}

export function buildOwnersView(input: {
  today: string;
  registrations: OwnerRegistration[];
  sessions: OwnerSession[];
  privates: OwnerPrivateSession[];
  programPlaces: OwnerProgramPlace[];
  locationId: number | null;
}): OwnersView {
  const { start, end } = weekAround(input.today);
  const placeOf = new Map(input.programPlaces.map((p) => [p.slug, p]));
  const placeName = (slug: string, fallback?: string) => placeOf.get(slug)?.locationName ?? (fallback?.trim() || NO_PLACE);
  const inPlace = (slug: string) => input.locationId === null || placeOf.get(slug)?.locationId === input.locationId;

  // Only terms that are live (listFutprepStaffSessions already leaves out
  // switched-off terms), so a finished term's children don't swell the counts.
  // With no live term at all, nothing is counted (Security's nit, 16 Dec).
  const liveTerms = new Set(input.sessions.map((s) => s.term_id));
  const termName = new Map(input.sessions.map((s) => [s.term_id, s.term_name]));
  const sessionPlace = new Map<string, string>();
  for (const s of input.sessions) if (!sessionPlace.has(s.program_slug) && s.location) sessionPlace.set(s.program_slug, s.location);

  const programmes = new Map<string, OwnersView["programmes"][number]>();
  const owes: OwnersView["owes"] = [];
  for (const r of input.registrations) {
    if (!liveTerms.has(r.term_id)) continue;
    if (!inPlace(r.program_slug)) continue;
    const key = `${r.program_slug}:${r.term_id}`;
    const place = placeName(r.program_slug, sessionPlace.get(r.program_slug));
    const row = programmes.get(key) ?? { key, program: r.program_name, term: termName.get(r.term_id) ?? "", place, registered: 0, trials: 0, paid: 0, owing: 0, owedCents: 0 };
    if (r.registration_status === "trial") row.trials += 1;
    if (REGISTERED.has(r.registration_status)) {
      row.registered += 1;
      const owed = PAID_UP.has(r.payment_status) ? 0 : balance(r.amount_due_cents, r.paid_cents);
      if (r.payment_status === "paid") row.paid += 1;
      if (owed > 0) {
        row.owing += 1;
        row.owedCents += owed;
        owes.push({ key: `r:${key}:${owes.length}`, child: r.child_name, what: r.program_name, place, balanceCents: owed });
      }
    }
    programmes.set(key, row);
  }

  const privatePlace = (p: OwnerPrivateSession) => p.location_name?.trim() || p.location_preference?.trim() || NO_PLACE;
  const privateInPlace = (p: OwnerPrivateSession) => input.locationId === null || (p.location_id ?? null) === input.locationId;

  // A private session owes from the day after it, if it isn't paid in full:
  // today's is usually paid at the session, and one ahead is not yet owed.
  for (const p of input.privates) {
    if (!privateInPlace(p) || !BOOKED.has(p.status) || p.requested_date >= input.today) continue;
    if (PAID_UP.has(p.payment_status)) continue;
    const owed = balance(p.price_cents ?? 0, p.paid_cents);
    if (owed > 0) owes.push({ key: `p:${p.id}`, child: p.child_name, what: `Private session, ${p.requested_date}`, place: privatePlace(p), balanceCents: owed });
  }
  owes.sort((a, b) => b.balanceCents - a.balanceCents || a.child.localeCompare(b.child));

  const days: OwnersView["week"] = [];
  for (let i = 0; i < 7; i++) days.push({ date: addDays(start, i), classes: [], privates: [] });
  const dayOf = new Map(days.map((d) => [d.date, d]));
  for (const s of input.sessions) {
    const day = dayOf.get(s.session_date);
    if (!day || s.status !== "scheduled" || !inPlace(s.program_slug)) continue;
    day.classes.push({ key: `s:${s.id}`, program: s.program_name, time: s.start_time, place: placeName(s.program_slug, s.location), expected: s.registered, taster: s.is_taster });
  }
  for (const p of input.privates) {
    const day = dayOf.get(p.requested_date);
    if (!day || p.status !== "accepted" || !privateInPlace(p)) continue;
    day.privates.push({ key: `p:${p.id}`, time: p.requested_start_time, minutes: p.duration_minutes, child: p.child_name, coach: p.assigned_coach_name ?? p.preferred_coach_name ?? "Coach to confirm", place: privatePlace(p) });
  }
  for (const d of days) {
    d.classes.sort((a, b) => byTime(a.time, b.time));
    d.privates.sort((a, b) => byTime(a.time, b.time));
  }

  const rows = [...programmes.values()].sort((a, b) => a.place.localeCompare(b.place) || a.program.localeCompare(b.program));
  return {
    weekStart: start,
    weekEnd: end,
    totals: {
      registered: rows.reduce((n, r) => n + r.registered, 0),
      paid: rows.reduce((n, r) => n + r.paid, 0),
      owing: owes.length,
      owedCents: owes.reduce((n, o) => n + o.balanceCents, 0),
    },
    programmes: rows,
    owes,
    week: days,
    waitingRequests: input.privates.filter((p) => p.status === "pending" && p.requested_date >= input.today && privateInPlace(p)).length,
  };
}
