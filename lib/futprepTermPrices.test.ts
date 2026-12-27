import { describe, expect, it } from "vitest";
import type { Offering } from "@/db/organizations";
import { termBadge, termPriceLabel, withTermPrice, withTermPrices, type FutprepTermPrice } from "./futprepTermPrices";

// Futprep's page shows the prices /futprep/register charges (Bex, 10 Dec
// 2026): the term rows, not the class offerings' own numbers.
const term2: FutprepTermPrice[] = [
  { slug: "lil-kickers", termName: "Term 2", termStartDate: "2027-01-09", termEndDate: "2027-03-13", weeklyFeeCents: 3400, termFeeCents: 34000 },
  { slug: "kickers", termName: "Term 2", termStartDate: "2027-01-09", termEndDate: "2027-03-13", weeklyFeeCents: 4200, termFeeCents: 42000 },
];

function offering(slug: string, type: Offering["type"], priceCents: number): Offering {
  return {
    id: 1, organizationId: 1, type, slug, name: slug, summary: null, priceCents, priceUnit: "per_session", inclusions: [], scheduleText: "Saturdays, 9:00-9:35 AM",
    ageMin: null, ageMax: null, ageLabel: null, termStart: "2026-09-05", termEnd: "2026-12-05", eventDate: null, doorsTime: null, ticketUrl: null, capacity: null,
    hourlyRateCents: null, dayRateCents: null, amenities: [], leadTimeText: null, imageUrl: null, actionUrl: null, isFeatured: false,
  };
}

describe("Futprep's class prices on its PortPass page", () => {
  it("shows the term price and the session price", () => {
    expect(termPriceLabel(term2[0])).toBe("$340 a term or $34 a session");
    expect(termPriceLabel(term2[1])).toBe("$420 a term or $42 a session");
  });

  it("a class takes its open term's prices and dates; its time is left alone", () => {
    const lil = withTermPrice(offering("lil-kickers", "program", 3500), term2);
    expect(lil).toMatchObject({ priceCents: 3400, priceUnit: "per_session", priceLabel: "$340 a term or $34 a session", termStart: "2027-01-09", termEnd: "2027-03-13", scheduleText: "Saturdays, 9:00-9:35 AM" });
  });

  it("leaves a private session, and a class with no open term, as they are", () => {
    const privateSession = offering("private-1on1", "service", 3500);
    expect(withTermPrice(privateSession, term2)).toBe(privateSession);
    const closed = offering("lil-kickers", "program", 3500);
    expect(withTermPrice(closed, [])).toBe(closed);
  });

  it("uses the first open term when two are open", () => {
    const term3 = { ...term2[0], termName: "Term 3", termStartDate: "2027-04-17", termEndDate: "2027-06-19", weeklyFeeCents: 3600, termFeeCents: 36000 };
    expect(withTermPrice(offering("lil-kickers", "program", 3500), [term3, term2[0]]).priceCents).toBe(3400);
  });

  it("patches every class in a listing", () => {
    const listing = withTermPrices({ offerings: [offering("lil-kickers", "program", 3500), offering("kickers", "program", 4500)] }, term2);
    expect(listing.offerings.map((o) => o.priceCents)).toEqual([3400, 4200]);
  });

  it("says the term in place of 'Open now'", () => {
    expect(termBadge(term2)).toBe("Term 2 · registration open · starts Sat 9 Jan");
    expect(termBadge(term2, { short: true })).toBe("Term 2 · registration open");
    expect(termBadge([])).toBeNull();
  });
});

// Any business's classes (Tyra's Tutoring, 10 Dec 2026, D2): a term with no
// weekly fee is paid for the term, and a class priced per month says how
// the term fee is split.
describe("a class paid for the term, or by the month", () => {
  const tutoring: FutprepTermPrice = { slug: "bgcse-maths", termName: "Term 1", termStartDate: "2027-01-22", termEndDate: "2027-05-14", weeklyFeeCents: 0, termFeeCents: 160000 };
  const monthly = (cents: number): Offering => ({ ...offering("bgcse-maths", "program", cents), priceUnit: "per_month", termStart: null, termEnd: null });

  it("says the monthly plan, its months and the term fee", () => {
    expect(termPriceLabel(tutoring, 40000)).toBe("$400 a month · 4 months ($1,600)");
    expect(withTermPrice(monthly(40000), [tutoring])).toMatchObject({ priceCents: 40000, priceUnit: "per_month", priceLabel: "$400 a month · 4 months ($1,600)", termStart: "2027-01-22", termEnd: "2027-05-14" });
  });

  it("a tutor's class, saved as a service, is priced and shown as a class; an event with the same slug isn't", () => {
    expect(withTermPrice({ ...monthly(40000), type: "service" }, [tutoring])).toMatchObject({ type: "program", priceUnit: "per_month", priceLabel: "$400 a month · 4 months ($1,600)" });
    const event: Offering = { ...monthly(40000), type: "event" };
    expect(withTermPrice(event, [tutoring])).toBe(event);
  });

  it("with no monthly price, or one that doesn't divide the term fee, shows the term fee alone", () => {
    expect(termPriceLabel(tutoring)).toBe("$1,600 a term");
    expect(termPriceLabel(tutoring, 45000)).toBe("$1,600 a term");
    expect(termPriceLabel(tutoring, 160000)).toBe("$1,600 a term");
    expect(withTermPrice(offering("bgcse-maths", "program", 40000), [tutoring])).toMatchObject({ priceCents: 160000, priceUnit: "per_term", priceLabel: "$1,600 a term" });
  });

  it("a class with a weekly fee keeps both prices, whatever its own unit", () => {
    expect(withTermPrice(monthly(40000), [{ ...tutoring, weeklyFeeCents: 10000 }]).priceLabel).toBe("$1,600 a term or $100 a session");
  });
});
