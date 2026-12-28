import type { Offering } from "@/db/organizations";
import { formatMoney } from "@/app/futprep/config";
import { shortDate } from "@/lib/futprepClasses";

// Futprep's class prices live in one place: its term rows (program_terms,
// edited from the staff screens), which /futprep/register charges from.
// Its PortPass page, class pages and Sports & Fitness card read the same
// rows through this file, so the page and the form always agree (Bex, 10
// Dec 2026: "fix live page first"). The class offerings' own price and
// term dates are only a fallback for when no term is open.
// Any business's classes work the same way (db/futprepTermPrices.ts takes
// its id): a term with no weekly fee is paid for the term, and a class
// offering priced per month (Tyra's Tutoring, 10 Dec 2026) says how the
// term fee is split.

// One open term of one class, as /futprep/register offers it.
export type FutprepTermPrice = {
  slug: string;
  termName: string;
  termStartDate: string;
  termEndDate: string;
  weeklyFeeCents: number;
  termFeeCents: number;
};

// "$340 a term or $34 a session"; with no weekly fee, "$1,600 a term", or,
// when the class is paid by the month and the months divide the term fee,
// "$400 a month · 4 months ($1,600)". A term with a weekly fee is offered
// weekly or for the term on the form, so it says those, whatever the unit.
export function termPriceLabel(term: Pick<FutprepTermPrice, "weeklyFeeCents" | "termFeeCents">, monthlyCents: number | null = null): string {
  const months = term.weeklyFeeCents <= 0 ? monthsOf(term.termFeeCents, monthlyCents) : null;
  if (months !== null) return `${formatMoney(monthlyCents as number)} a month · ${months} months (${formatMoney(term.termFeeCents)})`;
  if (term.weeklyFeeCents <= 0) return `${formatMoney(term.termFeeCents)} a term`;
  return `${formatMoney(term.termFeeCents)} a term or ${formatMoney(term.weeklyFeeCents)} a session`;
}

// How many monthly payments make the term fee, or null when the monthly
// price doesn't divide it into two or more whole months.
function monthsOf(termFeeCents: number, monthlyCents: number | null): number | null {
  if (!monthlyCents || monthlyCents <= 0 || termFeeCents % monthlyCents !== 0) return null;
  const months = termFeeCents / monthlyCents;
  return months >= 2 ? months : null;
}

// The class offering's monthly price, when it is priced by the month.
export function monthlyCentsOf(offering: Pick<Offering, "priceCents" | "priceUnit">): number | null {
  return offering.priceUnit === "per_month" && offering.priceCents !== null && offering.priceCents > 0 ? offering.priceCents : null;
}

// The term each class is offered for: the first open one (the one a parent
// joins now), as the form lists them.
function termFor(slug: string, terms: FutprepTermPrice[]): FutprepTermPrice | undefined {
  return terms.filter((term) => term.slug === slug).sort((a, b) => a.termStartDate.localeCompare(b.termStartDate))[0];
}

// Whether an offering can be a class: its type follows its subsection's
// template, and a tutor's is "service" (offeringTypeFor in the offerings
// route), so a class is told by sharing a slug with an open term.
export function mayBeClass(offering: Pick<Offering, "type">): boolean {
  return offering.type === "program" || offering.type === "service";
}

// A class with an open term, priced from it and shown as a class
// ("program") whatever type its subsection gave it.
export function withTermPrice(offering: Offering, terms: FutprepTermPrice[]): Offering {
  if (!mayBeClass(offering)) return offering;
  const term = termFor(offering.slug, terms);
  if (!term) return offering;
  const monthly = monthlyCentsOf(offering);
  const dates = { type: "program" as const, termStart: term.termStartDate, termEnd: term.termEndDate };
  if (term.weeklyFeeCents <= 0 && monthly !== null && monthsOf(term.termFeeCents, monthly) !== null) return { ...offering, ...dates, priceCents: monthly, priceUnit: "per_month", priceLabel: termPriceLabel(term, monthly) };
  if (term.weeklyFeeCents <= 0) return { ...offering, ...dates, priceCents: term.termFeeCents, priceUnit: "per_term", priceLabel: termPriceLabel(term) };
  return { ...offering, ...dates, priceCents: term.weeklyFeeCents, priceUnit: "per_session", priceLabel: termPriceLabel(term) };
}

export function withTermPrices<T extends { offerings: Offering[] }>(listing: T, terms: FutprepTermPrice[]): T {
  return { ...listing, offerings: listing.offerings.map((offering) => withTermPrice(offering, terms)) };
}

// "Sat 9 Jan".
function dayAndDate(iso: string): string {
  const day = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
  return `${day} ${shortDate(iso)}`;
}

// The page's badge in place of "Open now": "Term 2 · registration open ·
// starts Sat 9 Jan". `short` drops the start date (the Sports & Fitness
// card's chip). Null when no term is open.
export function termBadge(terms: FutprepTermPrice[], options: { short?: boolean } = {}): string | null {
  const first = [...terms].sort((a, b) => a.termStartDate.localeCompare(b.termStartDate))[0];
  if (!first) return null;
  const open = `${first.termName} · registration open`;
  return options.short ? open : `${open} · starts ${dayAndDate(first.termStartDate)}`;
}
