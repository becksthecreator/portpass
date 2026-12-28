// The "classes" page layout (Bex via HQ, 28 Dec 2026: Tyra's page, laid out
// like Futprep's in her colours, then done over as an editorial poster).
// Any business whose row has identity_layout = 'classes' gets it;
// everything on it comes from the business's own data, and a part with no
// data isn't drawn. Pure, shared by the page and the tests.
import type { FutprepAvailability } from "@/db/registrations";
import { AA, businessTheme, contrast, shadeUntil } from "@/lib/businessTheme";
import { isAnyAge } from "@/lib/futprepClasses";
import { generateWeeklySessionDates } from "@/lib/scheduling";

export const CLASSES_LAYOUT = "classes";

export function isClassesLayout(layout: string | null | undefined): boolean {
  return layout === CLASSES_LAYOUT;
}

const DEFAULT_PAPER = "#F7F4EF";

function validHex(value: unknown): string | null {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value.trim()) ? value.trim().toUpperCase() : null;
}

function themeText(theme: unknown, key: string, max: number): string | null {
  const value = theme && typeof theme === "object" ? (theme as Record<string, unknown>)[key] : null;
  const text = typeof value === "string" ? value.trim() : "";
  return text && text.length <= max ? text : null;
}

export type ClassesTheme = {
  // The dark ground (about 60% of the page) and the text on it.
  deep: string;
  onDeep: string;
  mutedOnDeep: string;
  // The highlight (about 10%): a word in the headline, numerals, a tile.
  accent: string;
  onAccent: string;
  // The light ground (about 30%), its text, quieter text and small
  // coloured text (labels, the struck break dates).
  paper: string;
  onPaper: string;
  mutedOnPaper: string;
  accentOnPaper: string;
  // Buttons: the brand colour, with text that reads on it.
  button: string;
  onButton: string;
};

// organizations.theme may give: background (the dark ground; also read by
// lib/businessTheme.ts), accent, accentDark and paper. Each is used only
// where the text on it reads at AA; otherwise a colour made from the brand
// colour takes its place, so no business can make its page unreadable.
export function classesTheme(brandColor: string | null, theme?: unknown): ClassesTheme {
  const base = businessTheme(brandColor, theme);
  const given = (theme && typeof theme === "object" ? theme : {}) as Record<string, unknown>;
  const deep = base.pageBg;

  const accentGiven = validHex(given.accent);
  const accent = accentGiven && contrast(accentGiven, deep) >= AA ? accentGiven : base.pageLink;

  // Text on the paper is the dark ground's colour, darkened where needed.
  const readsOn = (ground: string) => shadeUntil(deep, ground, "darker");
  const paperGiven = validHex(given.paper);
  const paper = paperGiven && contrast(readsOn(paperGiven), paperGiven) >= AA ? paperGiven : DEFAULT_PAPER;
  const accentDarkGiven = validHex(given.accentDark);

  return {
    deep,
    onDeep: base.pageInk,
    mutedOnDeep: base.pageMuted,
    accent,
    // The accent reads on the dark ground, so the dark ground reads on it.
    onAccent: deep,
    paper,
    onPaper: readsOn(paper),
    mutedOnPaper: shadeUntil("#5C5668", paper, "darker"),
    accentOnPaper: accentDarkGiven && contrast(accentDarkGiven, paper) >= AA ? accentDarkGiven : shadeUntil(base.brandText, paper, "darker"),
    button: base.fill,
    onButton: base.onFill,
  };
}

export function classesThemeVars(t: ClassesTheme): Record<string, string> {
  return {
    "--cl-deep": t.deep,
    "--cl-on-deep": t.onDeep,
    "--cl-muted-on-deep": t.mutedOnDeep,
    "--cl-accent": t.accent,
    "--cl-on-accent": t.onAccent,
    "--cl-paper": t.paper,
    "--cl-on-paper": t.onPaper,
    "--cl-muted-on-paper": t.mutedOnPaper,
    "--cl-accent-on-paper": t.accentOnPaper,
    "--cl-button": t.button,
    "--cl-on-button": t.onButton,
  };
}

export type HeadlinePart = { text: string; accent: boolean };

// The hero's statement: theme.headline (up to 80 characters; words between
// *asterisks* are set in the accent colour), else the business's name with
// its last word in the accent.
export function heroHeadline(name: string, theme?: unknown): { parts: HeadlinePart[]; isName: boolean } {
  const headline = themeText(theme, "headline", 80);
  if (headline) {
    const parts = headline.split(/(\*[^*]+\*)/).filter(Boolean).map((part) => (part.startsWith("*") && part.endsWith("*") && part.length > 2 ? { text: part.slice(1, -1), accent: true } : { text: part.replace(/\*/g, ""), accent: false }));
    return { parts: parts.filter((part) => part.text), isName: false };
  }
  const words = name.trim().split(/\s+/);
  if (words.length < 2) return { parts: [{ text: name.trim(), accent: true }], isName: true };
  return { parts: [{ text: `${words.slice(0, -1).join(" ")} `, accent: false }, { text: words[words.length - 1], accent: true }], isName: true };
}

// The closing line: theme.closing (up to 40 characters), else "Register now."
export function closingLine(theme?: unknown): string {
  return themeText(theme, "closing", 40) ?? "Register now.";
}

// A class is online when its location starts with the word "Online"
// ("Online", "Online (Zoom)"); the same rule as the registration form.
export function isOnlineLocation(location: string | null | undefined): boolean {
  return /^online\b/i.test((location ?? "").trim());
}

export type ScheduleDay = { date: string; off: boolean };

export type ClassFacts = {
  ages: string;
  online: boolean;
  day: string; // "Friday"
  time: string; // "5:00–7:00 PM"
  startDate: string;
  endDate: string;
  // Every class day of the term in order, with the break days marked off.
  schedule: ScheduleDay[];
  classCount: number;
  capacity: number;
  termFeeCents: number;
  closesAt: string | null;
};

// "5:00 PM" and "7:00 PM" read "5:00–7:00 PM"; mixed halves keep both.
export function timeRange(start: string, end: string | null): string {
  const a = start.trim();
  const b = (end ?? "").trim();
  if (!b) return a;
  const half = (t: string) => t.match(/\s*(AM|PM)$/i)?.[1]?.toUpperCase() ?? null;
  return half(a) && half(a) === half(b) ? `${a.replace(/\s*(AM|PM)$/i, "")}–${b}` : `${a}–${b}`;
}

function termSchedule(offer: FutprepAvailability): ScheduleDay[] {
  if (!offer.day || !offer.termStartDate || !offer.termEndDate) return [];
  const all = generateWeeklySessionDates({ startDate: offer.termStartDate, endDate: offer.termEndDate, dayOfWeek: offer.day, breakDates: [] });
  const off = new Set(offer.breakDates ?? []);
  return all.map((date) => ({ date, off: off.has(date) }));
}

// What the page says about each class, from the business's open public
// classes, by slug (an offering's slug equals its class's).
export function classFactsOf(offers: FutprepAvailability[]): Record<string, ClassFacts> {
  const facts: Record<string, ClassFacts> = {};
  for (const offer of offers) {
    if (facts[offer.slug] || offer.programType !== "term") continue;
    const schedule = termSchedule(offer);
    facts[offer.slug] = {
      ages: offer.audience === "adults" ? "Adults" : isAnyAge(offer) ? "All ages" : `Ages ${offer.ageLabel}`,
      online: isOnlineLocation(offer.location),
      day: offer.day,
      time: timeRange(offer.time, offer.endTime),
      startDate: offer.termStartDate,
      endDate: offer.termEndDate,
      schedule,
      classCount: schedule.filter((day) => !day.off).length,
      capacity: offer.capacity,
      termFeeCents: offer.termFeeCents,
      closesAt: offer.registrationClosesAt,
    };
  }
  return facts;
}

const SHORT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const WEEKDAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" });
const at = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`);

const SHORT_NASSAU = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "America/Nassau" });

// "22 Jan". A timestamp (a registration closing time) is read as the day
// in Nassau: 23:59 on 18 Jan there is 04:59 on the 19th in UTC.
export function shortDate(iso: string): string {
  return iso.length > 10 ? SHORT_NASSAU.format(new Date(iso)) : SHORT.format(at(iso));
}

// "Fri".
export function weekday(iso: string): string {
  return WEEKDAY.format(at(iso));
}

// "Friday" -> "Fri".
export function dayShort(day: string): string {
  return day.trim().slice(0, 3);
}

function money(cents: number): string {
  return `$${new Intl.NumberFormat("en-US", { maximumFractionDigits: cents % 100 === 0 ? 0 : 2, minimumFractionDigits: cents % 100 === 0 ? 0 : 2 }).format(cents / 100)}`;
}

const UNIT_WORDS: Record<string, string> = { per_month: "a month", per_session: "a session", per_term: "a term", per_hour: "an hour", per_day: "a day", per_person: "a person", per_child: "a child" };

export type Tile = { big: string; label: string; tone: "deep" | "paper" | "accent" };

// The fact tiles under the hero, in the order they are laid out. Only what
// the data holds; none when the class has no open term.
export function factTiles(price: { cents: number | null; unit: string | null }, facts: ClassFacts | undefined): Tile[] {
  if (!facts) return [];
  const tiles: Tile[] = [];
  if (facts.day) tiles.push({ big: dayShort(facts.day), label: facts.time, tone: "accent" });
  tiles.push({ big: `${shortDate(facts.startDate)} → ${shortDate(facts.endDate)}`, label: "The term", tone: "paper" });
  if (facts.classCount > 0) tiles.push({ big: String(facts.classCount), label: facts.classCount === 1 ? "class" : "classes", tone: "deep" });
  if (facts.capacity > 0) tiles.push({ big: String(facts.capacity), label: facts.capacity === 1 ? "seat" : "seats", tone: "paper" });
  if (price.cents !== null) {
    const unit = price.unit ? UNIT_WORDS[price.unit] ?? null : null;
    const months = price.unit === "per_month" && price.cents > 0 && facts.termFeeCents > 0 && facts.termFeeCents % price.cents === 0 ? facts.termFeeCents / price.cents : null;
    const label = [unit, months && months > 1 ? `${months} months · ${money(facts.termFeeCents)} in all` : null].filter(Boolean).join(" · ") || "the term";
    tiles.push({ big: money(price.cents), label, tone: "deep" });
  }
  tiles.push({ big: facts.ages, label: "Who it's for", tone: "accent" });
  return tiles;
}

// The poster's corner labels: the term, when and where, and the seats.
export function cornerLabels(facts: ClassFacts | undefined): string[] {
  if (!facts) return [];
  return [
    `${shortDate(facts.startDate)} → ${shortDate(facts.endDate)}`,
    [facts.online ? "Online" : null, facts.day ? `${facts.day}s ${facts.time}` : null].filter(Boolean).join(" · "),
    facts.capacity > 0 ? `${facts.capacity} seats` : "",
  ].filter(Boolean);
}

export type ClassStep = { title: string; text: string };

// How it works, in three steps. Payment is cash or bank transfer, paid to
// the business directly (PortPass never holds money; no card payments).
export function classSteps(businessName: string, online: boolean): ClassStep[] {
  return [
    { title: "Register", text: "Fill in one short form. It takes about two minutes." },
    { title: `Pay ${businessName} directly`, text: "In cash or by bank transfer. PortPass never holds your money." },
    online
      ? { title: "Get the class link", text: `${businessName} sends you the link to join the class online.` }
      : { title: "Come to the first class", text: `${businessName} confirms your place and the details.` },
  ];
}

// The description as at most three statement tiles: the first two
// paragraphs on their own, the rest together.
export function statementTiles(paragraphs: string[]): string[] {
  if (paragraphs.length <= 3) return paragraphs;
  return [paragraphs[0], paragraphs[1], paragraphs.slice(2).join(" ")];
}
