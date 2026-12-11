import { describe, expect, it } from "vitest";
import type { Offering } from "@/db/organizations";
import { withProgrammeCards, type OpenProgramme } from "./futprepProgrammeCards";

// Option B (10 Dec 2026, HQ): one card per open public programme, from its
// own rows; nothing written by hand, nothing "to confirm".
const lil: OpenProgramme = {
  programId: 1, termId: 158, slug: "lil-kickers", name: "Futprep Lil Kickers", programType: "term", ageMin: 1, ageMax: 3, ageLabel: "1½–3",
  day: "Saturday", time: "9:00 AM", endTime: "9:30 AM", location: "TEST field", weeklyFeeCents: 3400, termFeeCents: 34000,
  termName: "Term 2", termStartDate: "2027-01-09", termEndDate: "2027-03-13", dailyStartTime: null, dailyEndTime: null,
};
const juniors: OpenProgramme = { ...lil, programId: 174, termId: 170, slug: "juniors", name: "Futprep Juniors", ageMin: 6, ageMax: 9, ageLabel: "", time: "11:00 AM", endTime: "12:00 PM", weeklyFeeCents: 4500, termFeeCents: 45000 };
const camp: OpenProgramme = { ...lil, programId: 159, termId: 160, slug: "christmas-camp-2026", name: "Christmas Camp", programType: "camp", ageMin: 6, ageMax: 15, ageLabel: "", day: "Thu–Fri", dailyStartTime: "9:00 AM", dailyEndTime: "12:00 PM", weeklyFeeCents: 10000, termFeeCents: 10000, termName: "Christmas 2026", termStartDate: "2026-12-17", termEndDate: "2026-12-18" };

function offering(slug: string, type: Offering["type"], extra: Partial<Offering> = {}): Offering {
  return {
    id: 7, organizationId: 1, type, slug, name: slug, summary: null, priceCents: 3500, priceUnit: "per_session", inclusions: [], scheduleText: "Saturdays, 9:00-9:35 AM",
    ageMin: null, ageMax: null, ageLabel: null, termStart: "2026-09-05", termEnd: "2026-12-05", eventDate: null, doorsTime: null, ticketUrl: null, capacity: null,
    hourlyRateCents: null, dayRateCents: null, amenities: [], leadTimeText: null, imageUrl: null, actionUrl: null, isFeatured: false, ...extra,
  };
}

const listing = (offerings: Offering[]) => ({ organization: { id: 1 }, offerings });

describe("Futprep's class cards from its open programmes", () => {
  it("makes a card for each open public programme, from its own rows, before the private sessions", () => {
    const own = offering("lil-kickers", "program", { imageUrl: "https://example.com/approved.jpg", summary: "Own words", inclusions: ["Own list"] });
    const privateSession = offering("private-1on1", "service");
    const { offerings } = withProgrammeCards(listing([privateSession, own]), [lil, juniors]);
    expect(offerings.map((o) => o.slug)).toEqual(["lil-kickers", "juniors", "private-1on1"]);
    expect(offerings[0]).toMatchObject({ id: 7, imageUrl: "https://example.com/approved.jpg", summary: "Own words", inclusions: ["Own list"], scheduleText: "Saturdays, 9:00 AM–9:30 AM · TEST field", ageLabel: "1½–3", priceLabel: "$340 a term or $34 a session", termStart: "2027-01-09", actionUrl: "/futprep/register?program=lil-kickers&term=158" });
    expect(offerings[1]).toMatchObject({ id: -174, name: "Futprep Juniors", imageUrl: null, summary: null, inclusions: [], ageMin: 6, ageMax: 9, ageLabel: null, priceCents: 4500, priceLabel: "$450 a term or $45 a session" });
    expect(offerings[2]).toBe(privateSession);
  });

  it("drops a class with no open programme, and says a camp's price and days as they are", () => {
    const { offerings } = withProgrammeCards(listing([offering("kickers", "program")]), [camp]);
    expect(offerings.map((o) => o.slug)).toEqual(["christmas-camp-2026"]);
    expect(offerings[0]).toMatchObject({ scheduleText: "Thu–Fri, 9:00 AM–12:00 PM · TEST field", priceCents: 10000, priceUnit: null, priceLabel: "$100 for the camp" });
  });

  it("uses a programme's first open term, and leaves the listing alone when none is read", () => {
    const later = { ...lil, termId: 200, termName: "Term 3", termStartDate: "2027-04-17", termEndDate: "2027-06-19" };
    expect(withProgrammeCards(listing([]), [later, lil]).offerings[0].termStart).toBe("2027-01-09");
    const unchanged = listing([offering("kickers", "program")]);
    expect(withProgrammeCards(unchanged, [])).toBe(unchanged);
  });
});
