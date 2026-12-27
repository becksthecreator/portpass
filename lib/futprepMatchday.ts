import type { Offering } from "@/db/organizations";
import type { ComingProgramme } from "@/db/programmeInterest";
import { formatMoney } from "@/app/futprep/config";
import { formatPriceCents } from "@/app/_components/blocks/format";
import type { OpenProgramme } from "@/lib/futprepProgrammeCards";

// The cards of Futprep's "Matchday" page (look B, Bex's pick, 10 Dec 2026).
// Every word on a card is the programme's own data: nothing is written by
// hand here, and a programme that isn't confirmed shows no price, time or
// place (it is a waitlist card).

export type ClassCard = {
  kind: "class";
  slug: string;
  name: string;
  ages: string | null;
  when: string;
  where: string | null;
  price: string;
  priceNote: string | null;
  href: string;
  action: string;
  imageUrl: string | null;
};

export type WaitlistCard = { kind: "waitlist"; slug: string; name: string; ages: string | null; when: string | null; where: string | null; note: string | null };

// "Ages 1½–3"; Futprep's own label wins over the whole years.
export function agesOf(min: number | null, max: number | null, label?: string | null): string | null {
  if (label) return `Ages ${label}`;
  if (min !== null && max !== null) return `Ages ${min}–${max}`;
  if (min !== null) return `Ages ${min}+`;
  return null;
}

// "9:00–9:30 AM" when both ends share AM or PM; "11:00 AM–12:00 PM" when not.
export function timeRange(start: string, end: string): string {
  // A programme with no end time is read with the start time in its place:
  // say the start once, never "9:00–9:00 AM".
  if (!end.trim() || end.trim() === start.trim()) return start.trim();
  const a = /^(.*\S)\s*(AM|PM)$/i.exec(start.trim());
  const b = /^(.*\S)\s*(AM|PM)$/i.exec(end.trim());
  if (a && b && a[2].toUpperCase() === b[2].toUpperCase()) return `${a[1]}–${b[1]} ${b[2].toUpperCase()}`;
  return [start, end].filter(Boolean).join("–");
}

function when(programme: OpenProgramme): string {
  const day = /^[A-Z][a-z]+day$/.test(programme.day) ? `${programme.day}s` : programme.day;
  const camp = programme.programType === "camp";
  const time = timeRange(camp ? programme.dailyStartTime || programme.time : programme.time, camp ? programme.dailyEndTime || programme.endTime : programme.endTime);
  return [day, time].filter(Boolean).join(", ");
}

function price(programme: OpenProgramme): { price: string; priceNote: string | null } {
  if (programme.programType === "camp") return { price: `${formatMoney(programme.termFeeCents)} for the camp`, priceNote: null };
  if (programme.weeklyFeeCents <= 0) return { price: `${formatMoney(programme.termFeeCents)} a term`, priceNote: null };
  return { price: `${formatMoney(programme.termFeeCents)} a term`, priceNote: `or ${formatMoney(programme.weeklyFeeCents)} a session` };
}

// Youngest first (HQ for Bex, 12 Dec); a programme with no ages after
// those with them, then by name.
function byAge(a: { ageMin: number | null; name: string }, b: { ageMin: number | null; name: string }): number {
  return (a.ageMin ?? Infinity) - (b.ageMin ?? Infinity) || a.name.localeCompare(b.name);
}

// One card per open public programme (its first open term), youngest
// first. A class offering with the same slug lends its photo (already
// consent-checked by the listing).
export function classCards(programmes: OpenProgramme[], offerings: Offering[], registerPath = "/futprep/register"): ClassCard[] {
  const first = new Map<string, OpenProgramme>();
  for (const programme of [...programmes].sort((a, b) => a.termStartDate.localeCompare(b.termStartDate))) {
    if (!first.has(programme.slug)) first.set(programme.slug, programme);
  }
  return [...first.values()].sort(byAge).map(({ slug }) => {
    const programme = first.get(slug) as OpenProgramme;
    const own = offerings.find((offering) => offering.type === "program" && offering.slug === slug);
    return {
      kind: "class",
      slug,
      name: own?.name ?? programme.name,
      ages: agesOf(programme.ageMin, programme.ageMax, programme.ageLabel || null),
      when: when(programme),
      where: programme.location || null,
      ...price(programme),
      href: `${registerPath}?program=${encodeURIComponent(slug)}&term=${programme.termId}`,
      action: "Register",
      imageUrl: own?.imageUrl ?? null,
    };
  });
}

// Coming programmes not already open (a programme opens: its class card
// replaces its waitlist card). The ages show unless switched off; the day,
// time and place only when the business switched them on (0026), as the
// rows have them ("Tuesdays and Thursdays, 3:45–4:30 PM").
export function waitlistCards(coming: ComingProgramme[], open: ClassCard[]): WaitlistCard[] {
  const openSlugs = new Set(open.map((card) => card.slug));
  // Youngest first; one whose ages are hidden goes after those that show them.
  const shown = (programme: ComingProgramme) => ({ ageMin: programme.showAges ? programme.ageMin : null, name: programme.name });
  return coming.filter((programme) => !openSlugs.has(programme.slug)).sort((a, b) => byAge(shown(a), shown(b))).map((programme) => {
    const time = programme.startTime.trim() ? timeRange(programme.startTime, programme.endTime ?? "") : "";
    const when = programme.showSchedule ? [programme.day.trim(), time].filter(Boolean).join(", ") || null : null;
    const where = programme.showSchedule ? programme.location.trim() || null : null;
    return { kind: "waitlist", slug: programme.slug, name: programme.name, ages: programme.showAges ? agesOf(programme.ageMin, programme.ageMax) : null, when, where, note: programme.note };
  });
}

// The private sessions card: each published private session's length and
// price, as the business set them ("30 min · $35").
export function privateSessionLines(offerings: Offering[]): string[] {
  return offerings
    .filter((offering) => offering.type === "service" && offering.priceCents !== null)
    .map((offering) => `${offering.name.replace(/^private session\s*·\s*/i, "")} · ${formatPriceCents(offering.priceCents as number)}`);
}

// The page's gallery photos, in order, without the hero: the first one sits
// beside the coaches, and the strip under them takes up to four more, so no
// photo shows twice (HQ, 12 Dec: the hero repeated in the strip).
export const STRIP_MAX = 4;
export function pagePhotos(urls: string[], heroUrl: string | null): { coaches: string | null; strip: string[] } {
  const rest = [...new Set(urls)].filter((url) => url !== heroUrl);
  return { coaches: rest[0] ?? null, strip: rest.slice(1, 1 + STRIP_MAX) };
}

// "Futprep Lil Kickers" reads "Lil Kickers" on Futprep's own page.
export function shortName(name: string): string {
  return name.replace(/^futprep\s+/i, "") || name;
}

// A card's title: the short name without an "(ages 3-5)" the row carries in
// its name, since the card's age tag says it ("Fundamentals", "Ages 3–5").
export function cardTitle(name: string): string {
  return shortName(name).replace(/\s*\(\s*ages?\b[^)]*\)\s*$/i, "").trim() || shortName(name);
}

// The coaches section: the coaches' own order, names and titles as stored.
// The first (Futprep's founder, sort order 10) shows the whole stored bio;
// the rest show a name and a title. Nothing is written by hand here.
export type CoachLine = { name: string; title: string | null; bio: string | null };
export function coachLineup(coaches: { display_name: string; position_title: string | null; bio: string | null }[]): { lead: CoachLine | null; others: CoachLine[] } {
  const lines = coaches.map((coach) => ({ name: coach.display_name.trim(), title: coach.position_title?.trim() || null, bio: coach.bio?.trim() || null })).filter((coach) => coach.name);
  const [lead, ...others] = lines;
  return { lead: lead ?? null, others: others.map((coach) => ({ ...coach, bio: null })) };
}

// "Sat 9 Jan" style heading for the closing block: "Term 2 starts Saturday 9 January".
export function termStartsLine(programmes: OpenProgramme[]): string | null {
  const first = programmes.filter((programme) => programme.programType === "term").sort((a, b) => a.termStartDate.localeCompare(b.termStartDate))[0];
  if (!first) return null;
  const date = new Date(`${first.termStartDate}T12:00:00Z`);
  const day = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(date);
  return `${first.termName} starts ${day.replace(",", "")}`;
}
