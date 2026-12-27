import { describe, expect, it } from "vitest";
import type { Offering } from "@/db/organizations";
import type { ComingProgramme } from "@/db/programmeInterest";
import type { OpenProgramme } from "./futprepProgrammeCards";
import { agesOf, cardTitle, classCards, coachLineup, pagePhotos, privateSessionLines, shortName, termStartsLine, timeRange, waitlistCards } from "./futprepMatchday";

// Look B "Matchday" (Bex's pick, 10 Dec 2026): every word on a card is the
// programme's own data; a programme that isn't confirmed shows none.
const lil: OpenProgramme = {
  programId: 1, termId: 158, slug: "lil-kickers", name: "Futprep Lil Kickers", programType: "term", ageMin: 1, ageMax: 3, ageLabel: "1½–3",
  day: "Saturday", time: "9:00 AM", endTime: "9:30 AM", location: "Lyford Cay Lower Campus", weeklyFeeCents: 3400, termFeeCents: 34000,
  termName: "Term 2", termStartDate: "2027-01-09", termEndDate: "2027-03-13", dailyStartTime: null, dailyEndTime: null,
};

function offering(slug: string, type: Offering["type"], extra: Partial<Offering> = {}): Offering {
  return {
    id: 7, organizationId: 1, type, slug, name: slug, summary: null, priceCents: 3500, priceUnit: "per_session", inclusions: [], scheduleText: null,
    ageMin: null, ageMax: null, ageLabel: null, termStart: null, termEnd: null, eventDate: null, doorsTime: null, ticketUrl: null, capacity: null,
    hourlyRateCents: null, dayRateCents: null, amenities: [], leadTimeText: null, imageUrl: null, actionUrl: null, isFeatured: false, ...extra,
  };
}

describe("Futprep's Matchday cards", () => {
  it("builds a class card from the programme's rows, with its offering's approved photo", () => {
    const [card] = classCards([lil], [offering("lil-kickers", "program", { name: "Futprep Lil Kickers", imageUrl: "https://example.com/ok.jpg" })]);
    expect(card).toEqual({
      kind: "class", slug: "lil-kickers", name: "Futprep Lil Kickers", ages: "Ages 1½–3", when: "Saturdays, 9:00–9:30 AM", where: "Lyford Cay Lower Campus",
      price: "$340 a term", priceNote: "or $34 a session", href: "/futprep/register?program=lil-kickers&term=158", action: "Register", imageUrl: "https://example.com/ok.jpg",
    });
  });

  it("says a camp's price and days as they are, and a term with no weekly fee as the term", () => {
    const camp = { ...lil, slug: "camp", programType: "camp" as const, day: "Thu–Fri", dailyStartTime: "9:00 AM", dailyEndTime: "12:00 PM", termFeeCents: 10000 };
    expect(classCards([camp], [])[0]).toMatchObject({ when: "Thu–Fri, 9:00 AM–12:00 PM", price: "$100 for the camp", priceNote: null, imageUrl: null });
    expect(classCards([{ ...lil, weeklyFeeCents: 0 }], [])[0]).toMatchObject({ price: "$340 a term", priceNote: null });
  });

  const soon = (extra: Partial<ComingProgramme> = {}): ComingProgramme => ({
    id: 174, slug: "juniors", name: "Futprep Juniors", ageMin: 6, ageMax: 9, showAges: true, showSchedule: false,
    day: "Saturday", startTime: "11:00 AM", endTime: "12:00 PM", location: "LCIS", note: null, ...extra,
  });

  it("gives a coming programme a waitlist card with its name and ages only, until it opens", () => {
    const coming = [soon(), soon({ id: 1, slug: "lil-kickers", name: "Futprep Lil Kickers", ageMin: 1, ageMax: 3 })];
    expect(waitlistCards(coming, classCards([lil], []))).toEqual([{ kind: "waitlist", slug: "juniors", name: "Futprep Juniors", ages: "Ages 6–9", when: null, where: null, note: null }]);
  });

  it("shows a waitlist card's days, time and place only when switched on, and hides unconfirmed ages", () => {
    const meridian = soon({ slug: "futprep-meridian-futsal", name: "Meridian Futsal", ageMin: 0, ageMax: 18, showAges: false, showSchedule: true, day: "Tuesdays and Thursdays", startTime: "3:45 PM", endTime: "4:30 PM", location: "Meridian School" });
    expect(waitlistCards([meridian], [])[0]).toMatchObject({ ages: null, when: "Tuesdays and Thursdays, 3:45–4:30 PM", where: "Meridian School" });
    expect(waitlistCards([soon({ showSchedule: true, startTime: "", location: " " })], [])[0]).toMatchObject({ when: "Saturday", where: null });
  });

  it("shows a waitlist card's note only when the business set one", () => {
    expect(waitlistCards([soon({ note: "Mainly for Meridian School students." })], [])[0].note).toBe("Mainly for Meridian School students.");
    expect(waitlistCards([soon()], [])[0].note).toBeNull();
  });

  it("lists classes youngest first, whatever order the rows come in", () => {
    const kickers = { ...lil, programId: 2, termId: 159, slug: "kickers", name: "Futprep Kickers", ageMin: 3, ageMax: 6, ageLabel: "" };
    expect(classCards([kickers, lil], []).map((card) => card.slug)).toEqual(["lil-kickers", "kickers"]);
  });

  it("lists coming programmes youngest first, with hidden ages after the rest", () => {
    const coming = [
      soon({ slug: "futprep-meridian-futsal", name: "Meridian Futsal", ageMin: 0, ageMax: 18, showAges: false }),
      soon({ slug: "fundamentals-9-12", name: "FutPrep Fundamentals (ages 9-12)", ageMin: 9, ageMax: 12 }),
      soon(),
      soon({ slug: "fundamentals-3-5", name: "FutPrep Fundamentals (ages 3-5)", ageMin: 3, ageMax: 5 }),
    ];
    expect(waitlistCards(coming, []).map((card) => card.slug)).toEqual(["fundamentals-3-5", "juniors", "fundamentals-9-12", "futprep-meridian-futsal"]);
  });

  it("titles a card without the ages its row name carries, which the age tag shows", () => {
    expect(cardTitle("FutPrep Fundamentals (ages 3-5)")).toBe("Fundamentals");
    expect(cardTitle("Futprep Lil Kickers")).toBe("Lil Kickers");
    expect(cardTitle("Futprep St Andrew's")).toBe("St Andrew's");
    expect(agesOf(3, 5)).toBe("Ages 3–5");
  });

  it("formats times, ages, names, private sessions and the closing line", () => {
    expect(timeRange("11:00 AM", "12:00 PM")).toBe("11:00 AM–12:00 PM");
    expect(timeRange("9:00 AM", "9:00 AM")).toBe("9:00 AM");
    expect(timeRange("9:00 AM", "")).toBe("9:00 AM");
    expect(agesOf(null, null)).toBeNull();
    expect(shortName("FutPrep Fundamentals (ages 3-5)")).toBe("Fundamentals (ages 3-5)");
    expect(privateSessionLines([offering("private-1on1", "service", { name: "Private session · 30 min", priceCents: 3500 }), offering("lil-kickers", "program")])).toEqual(["30 min · $35"]);
    expect(termStartsLine([lil])).toBe("Term 2 starts Saturday 9 January");
    expect(termStartsLine([])).toBeNull();
  });
});

describe("pagePhotos", () => {
  const urls = ["a", "b", "hero", "c", "d", "e", "f", "g"];
  it("never repeats the hero, puts the first other photo beside the coaches and caps the strip at four", () => {
    expect(pagePhotos(urls, "hero")).toEqual({ coaches: "a", strip: ["b", "c", "d", "e"] });
    expect(pagePhotos(urls, "hero").strip).not.toContain("hero");
  });
  it("copes with few photos and no hero", () => {
    expect(pagePhotos(["hero"], "hero")).toEqual({ coaches: null, strip: [] });
    expect(pagePhotos(["hero", "a", "b", "c"], "hero")).toEqual({ coaches: "a", strip: ["b", "c"] });
    expect(pagePhotos(["a", "b"], null)).toEqual({ coaches: "a", strip: ["b"] });
    expect(pagePhotos(["a", "a", "b"], null)).toEqual({ coaches: "a", strip: ["b"] });
  });
});

describe("coachLineup", () => {
  const coach = (display_name: string, position_title: string, bio: string) => ({ display_name, position_title, bio });
  it("keeps the stored order, names and titles, and only the first coach's whole bio", () => {
    const bio = "A long stored bio. ".repeat(20).trim();
    expect(coachLineup([coach("Coach A", "Founder & CEO · Coach", bio), coach("Coach B", "Coach", "Short bio"), coach("Kiki", " ", "")])).toEqual({
      lead: { name: "Coach A", title: "Founder & CEO · Coach", bio },
      others: [{ name: "Coach B", title: "Coach", bio: null }, { name: "Kiki", title: null, bio: null }],
    });
  });
  it("has no lead when there are no coaches", () => {
    expect(coachLineup([])).toEqual({ lead: null, others: [] });
  });
});
