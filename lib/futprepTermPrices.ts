import type { Offering } from "@/db/organizations";
import { formatMoney } from "@/app/futprep/config";
import { shortDate } from "@/lib/futprepClasses";

// Futprep's class prices live in one place: its term rows (program_terms,
// edited from the staff screens), which /futprep/register charges from.
// Its PortPass page, class pages and Sports & Fitness card read the same
// rows through this file, so the page and the form always agree (Bex, 10
// Dec 2026: "fix live page first"). The class offerings' own price and
// term dates are only a fallback for when no term is open.

// One open term of one class, as /futprep/register offers it.
export type FutprepTermPrice = {
  slug: string;
  termName: string;
  termStartDate: string;
  termEndDate: string;
  weeklyFeeCents: number;
  termFeeCents: number;
};

// "$340 a term or $34 a session".
export function termPriceLabel(term: Pick<FutprepTermPrice, "weeklyFeeCents" | "termFeeCents">): string {
  return `${formatMoney(term.termFeeCents)} a term or ${formatMoney(term.weeklyFeeCents)} a session`;
}

// The term each class is offered for: the first open one (the one a parent
// joins now), as the form lists them.
function termFor(slug: string, terms: FutprepTermPrice[]): FutprepTermPrice | undefined {
  return terms.filter((term) => term.slug === slug).sort((a, b) => a.termStartDate.localeCompare(b.termStartDate))[0];
}

export function withTermPrice(offering: Offering, terms: FutprepTermPrice[]): Offering {
  if (offering.type !== "program") return offering;
  const term = termFor(offering.slug, terms);
  if (!term) return offering;
  return { ...offering, priceCents: term.weeklyFeeCents, priceUnit: "per_session", priceLabel: termPriceLabel(term), termStart: term.termStartDate, termEnd: term.termEndDate };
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
