import type { Offering } from "@/db/organizations";
import type { FutprepAvailability } from "@/db/registrations";
import { formatMoney } from "@/app/futprep/config";
import { termPriceLabel } from "@/lib/futprepTermPrices";

// Futprep's class cards come from its programmes (10 Dec 2026, HQ, option
// B): one card for every public programme with a term open for
// registration, from the same rows /futprep/register lists (programs and
// program_terms). Nothing on a card is written by hand: ages, day and
// time, place, term dates and price are the programme's own. A programme
// that isn't public or has no open term gets no card, and none says "to
// confirm". A class offering with the same slug (Lil Kickers, Kickers)
// lends its card its photo, summary and list; otherwise there is no photo
// and the card stands without one.
export type OpenProgramme = Pick<
  FutprepAvailability,
  "programId" | "termId" | "slug" | "name" | "programType" | "ageMin" | "ageMax" | "ageLabel" | "day" | "time" | "endTime" | "location" | "weeklyFeeCents" | "termFeeCents" | "termName" | "termStartDate" | "termEndDate" | "dailyStartTime" | "dailyEndTime"
>;

// "Saturdays, 9:00 AM–9:30 AM · Lyford Cay": one weekday reads as every
// week; a camp's "Thu–Fri" stays as it is.
function scheduleOf(programme: OpenProgramme): string {
  const day = /^[A-Z][a-z]+day$/.test(programme.day) ? `${programme.day}s` : programme.day;
  const start = programme.programType === "camp" ? programme.dailyStartTime || programme.time : programme.time;
  const end = programme.programType === "camp" ? programme.dailyEndTime || programme.endTime : programme.endTime;
  const when = [day, [start, end].filter(Boolean).join("–")].filter(Boolean).join(", ");
  return [when, programme.location].filter(Boolean).join(" · ");
}

// A camp is paid once; a term class for the term or by the session (or the
// term only, when it has no weekly fee).
function priceOf(programme: OpenProgramme): Pick<Offering, "priceCents" | "priceUnit" | "priceLabel"> {
  if (programme.programType === "camp") return { priceCents: programme.termFeeCents, priceUnit: null, priceLabel: `${formatMoney(programme.termFeeCents)} for the camp` };
  if (programme.weeklyFeeCents <= 0) return { priceCents: programme.termFeeCents, priceUnit: "per_term", priceLabel: termPriceLabel(programme) };
  return { priceCents: programme.weeklyFeeCents, priceUnit: "per_session", priceLabel: termPriceLabel(programme) };
}

export function programmeCard(programme: OpenProgramme, own: Offering | undefined, organizationId: number, registerPath: string): Offering {
  return {
    id: own?.id ?? -programme.programId,
    organizationId,
    type: "program",
    slug: programme.slug,
    name: own?.name ?? programme.name,
    summary: own?.summary ?? null,
    inclusions: own?.inclusions ?? [],
    scheduleText: scheduleOf(programme),
    ageMin: programme.ageMin,
    ageMax: programme.ageMax,
    ageLabel: programme.ageLabel || null,
    termStart: programme.termStartDate,
    termEnd: programme.termEndDate,
    eventDate: null,
    doorsTime: null,
    ticketUrl: null,
    capacity: null,
    hourlyRateCents: null,
    dayRateCents: null,
    amenities: [],
    leadTimeText: null,
    imageUrl: own?.imageUrl ?? null,
    actionUrl: `${registerPath}?program=${encodeURIComponent(programme.slug)}&term=${programme.termId}`,
    isFeatured: own?.isFeatured ?? false,
    ...priceOf(programme),
  };
}

// The listing with its class offerings replaced by one card per open
// public programme (its first open term), classes first, then everything
// else (private sessions) as it was. With no open programme read -- none
// open, or the read failed -- the listing is left as it is.
export function withProgrammeCards<T extends { organization: { id: number }; offerings: Offering[] }>(listing: T, programmes: OpenProgramme[], registerPath = "/futprep/register"): T {
  if (programmes.length === 0) return listing;
  const first = new Map<string, OpenProgramme>();
  for (const programme of [...programmes].sort((a, b) => a.termStartDate.localeCompare(b.termStartDate))) {
    if (!first.has(programme.slug)) first.set(programme.slug, programme);
  }
  const order = [...new Set(programmes.map((programme) => programme.slug))];
  const cards = order.map((slug) => {
    const programme = first.get(slug) as OpenProgramme;
    const own = listing.offerings.find((offering) => offering.type === "program" && offering.slug === slug);
    return programmeCard(programme, own, listing.organization.id, registerPath);
  });
  return { ...listing, offerings: [...cards, ...listing.offerings.filter((offering) => offering.type !== "program")] };
}
