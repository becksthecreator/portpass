import { describe, expect, it } from "vitest";
import type { FutprepAvailability } from "@/db/registrations";
import { AA, contrast } from "@/lib/businessTheme";
import { classesTheme, classFactsOf, classSteps, closingLine, cornerLabels, factTiles, heroHeadline, isClassesLayout, isOnlineLocation, shortDate, statementTiles, timeRange, type ClassFacts } from "./classesLayout";

const TYRA_THEME = { background: "#3D0B5C", accent: "#F7A3A0", accentDark: "#B03A48", paper: "#FAF4EE" };

function readsEverywhere(t: ReturnType<typeof classesTheme>) {
  expect(contrast(t.onDeep, t.deep)).toBeGreaterThanOrEqual(AA);
  expect(contrast(t.mutedOnDeep, t.deep)).toBeGreaterThanOrEqual(AA);
  expect(contrast(t.accent, t.deep)).toBeGreaterThanOrEqual(AA);
  expect(contrast(t.onAccent, t.accent)).toBeGreaterThanOrEqual(AA);
  expect(contrast(t.onPaper, t.paper)).toBeGreaterThanOrEqual(AA);
  expect(contrast(t.mutedOnPaper, t.paper)).toBeGreaterThanOrEqual(AA);
  expect(contrast(t.accentOnPaper, t.paper)).toBeGreaterThanOrEqual(AA);
}

describe("the classes layout", () => {
  it("is chosen only by identity_layout 'classes'", () => {
    expect(isClassesLayout("classes")).toBe(true);
    for (const other of [null, undefined, "overlay", "split", "Classes", ""]) expect(isClassesLayout(other)).toBe(false);
  });

  it("uses a business's own colours where they read at AA", () => {
    const t = classesTheme("#62078A", TYRA_THEME);
    expect(t).toMatchObject({ deep: "#3D0B5C", accent: "#F7A3A0", onAccent: "#3D0B5C", paper: "#FAF4EE", onPaper: "#3D0B5C", accentOnPaper: "#B03A48" });
    readsEverywhere(t);
  });

  it("replaces a colour that would not read, and still reads everywhere", () => {
    // A pale accent on a pale page, a dark paper and a pale accentDark.
    const t = classesTheme("#62078A", { background: "#3D0B5C", accent: "#4A1068", accentDark: "#F7C6C4", paper: "#2B2B2B" });
    expect(t.accent).not.toBe("#4A1068");
    expect(t.paper).not.toBe("#2B2B2B");
    expect(t.accentOnPaper).not.toBe("#F7C6C4");
    readsEverywhere(t);
  });

  it("reads everywhere from a brand colour alone, bright or dark, or none", () => {
    for (const brand of ["#62078A", "#E4FB3E", "#2463AE", "#D6336C", null]) readsEverywhere(classesTheme(brand, {}));
    readsEverywhere(classesTheme("#62078A", "not an object"));
  });

  it("sets the business's name in the hero, its last word in the accent, unless it gave a short headline", () => {
    expect(heroHeadline("TEST Tutoring", {})).toEqual({ parts: [{ text: "TEST ", accent: false }, { text: "Tutoring", accent: true }], isName: true });
    expect(heroHeadline("TEST", {})).toEqual({ parts: [{ text: "TEST", accent: true }], isName: true });
    expect(heroHeadline("TEST Tutoring", { headline: " Biology, *made clear.* " })).toEqual({ parts: [{ text: "Biology, ", accent: false }, { text: "made clear.", accent: true }], isName: false });
    expect(heroHeadline("TEST Tutoring", { headline: "x".repeat(81) }).isName).toBe(true);
    expect(heroHeadline("TEST Tutoring", { headline: 7 }).isName).toBe(true);
  });

  it("closes on Register now. unless the business gave a short closing line", () => {
    expect(closingLine({})).toBe("Register now.");
    expect(closingLine({ closing: " Join the term. " })).toBe("Join the term.");
    expect(closingLine({ closing: "x".repeat(41) })).toBe("Register now.");
  });

  it("calls a class online when its location starts with the word Online", () => {
    expect(isOnlineLocation("Online")).toBe(true);
    expect(isOnlineLocation(" online (Zoom)")).toBe(true);
    expect(isOnlineLocation("Onlineville Hall")).toBe(false);
    expect(isOnlineLocation("Lyford Cay")).toBe(false);
    expect(isOnlineLocation(null)).toBe(false);
  });

  it("says who a class is for: All ages for 0 to 99, Adults, or its age range", () => {
    const offer = (slug: string, over: Partial<FutprepAvailability>) => ({ slug, programType: "term", audience: "children", ageMin: 4, ageMax: 10, ageMinMonths: null, ageMaxMonths: null, ageLabel: "4–10", location: "TEST hall", day: "", time: "5:00 PM", endTime: "6:00 PM", termStartDate: "", termEndDate: "", breakDates: [], capacity: 10, termFeeCents: 0, registrationClosesAt: null, ...over }) as FutprepAvailability;
    const facts = classFactsOf([
      offer("any", { ageMin: 0, ageMax: 99, ageLabel: "0–99", location: "Online" }),
      offer("grown", { audience: "adults", ageMin: 18, ageMax: 99 }),
      offer("kids", {}),
      offer("kids", { ageLabel: "a second term of the same class" }),
      offer("camp", { programType: "camp" } as Partial<FutprepAvailability>),
    ]);
    expect(Object.keys(facts).sort()).toEqual(["any", "grown", "kids"]);
    expect([facts.any.ages, facts.any.online, facts.grown.ages, facts.kids.ages, facts.kids.online]).toEqual(["All ages", true, "Adults", "Ages 4–10", false]);
  });

  it("lists every class day of the term, marks the break days off and counts the rest", () => {
    const facts = classFactsOf([{ slug: "bio", programType: "term", audience: "children", ageMin: 0, ageMax: 99, ageMinMonths: null, ageMaxMonths: null, ageLabel: "0–99", location: "Online", day: "Friday", time: "5:00 PM", endTime: "7:00 PM", termStartDate: "2027-01-22", termEndDate: "2027-04-30", breakDates: ["2027-03-26"], capacity: 10, termFeeCents: 160000, registrationClosesAt: "2027-01-19T04:59:00Z" } as unknown as FutprepAvailability]).bio;
    expect(facts.schedule).toHaveLength(15);
    expect(facts.schedule.filter((day) => day.off).map((day) => day.date)).toEqual(["2027-03-26"]);
    expect(facts.classCount).toBe(14);
    expect(facts.time).toBe("5:00–7:00 PM");
  });

  it("writes times, dates and the closing day the way people read them", () => {
    expect(timeRange("5:00 PM", "7:00 PM")).toBe("5:00–7:00 PM");
    expect(timeRange("11:00 AM", "1:00 PM")).toBe("11:00 AM–1:00 PM");
    expect(timeRange("5:00 PM", null)).toBe("5:00 PM");
    expect(shortDate("2027-01-22")).toBe("22 Jan");
    // 23:59 on 18 Jan in Nassau is the 19th in UTC; it reads 18 Jan.
    expect(shortDate("2027-01-19T04:59:00Z")).toBe("18 Jan");
  });

  const FACTS: ClassFacts = { ages: "All ages", online: true, day: "Friday", time: "5:00–7:00 PM", startDate: "2027-01-22", endDate: "2027-04-30", schedule: [], classCount: 14, capacity: 10, termFeeCents: 160000, closesAt: null };

  it("lays out the fact tiles from the data, the monthly price with the term total", () => {
    const tiles = factTiles({ cents: 40000, unit: "per_month" }, FACTS);
    expect(tiles.map((tile) => tile.big)).toEqual(["Fri", "22 Jan → 30 Apr", "14", "10", "$400", "All ages"]);
    expect(tiles[4].label).toBe("a month · 4 months · $1,600 in all");
    expect(factTiles({ cents: null, unit: null }, { ...FACTS, day: "", capacity: 0 }).map((tile) => tile.big)).toEqual(["22 Jan → 30 Apr", "14", "All ages"]);
    expect(factTiles({ cents: 40000, unit: "per_month" }, undefined)).toEqual([]);
  });

  it("puts the term, when and where, and the seats in the poster's corners", () => {
    expect(cornerLabels(FACTS)).toEqual(["22 Jan → 30 Apr", "Online · Fridays 5:00–7:00 PM", "10 seats"]);
    expect(cornerLabels(undefined)).toEqual([]);
  });

  it("keeps the description to three statement tiles at most", () => {
    expect(statementTiles(["a", "b"])).toEqual(["a", "b"]);
    expect(statementTiles(["a", "b", "c", "d"])).toEqual(["a", "b", "c d"]);
  });

  it("explains three steps, paid to the business in cash or by bank transfer, never by card", () => {
    const online = classSteps("TEST Tutoring", true);
    expect(online).toHaveLength(3);
    expect(online[1].title).toBe("Pay TEST Tutoring directly");
    expect(online[2].text).toContain("link");
    expect(classSteps("TEST Tutoring", false)[2].title).toBe("Come to the first class");
    expect(JSON.stringify([online, classSteps("TEST Tutoring", false)])).not.toMatch(/card/i);
  });
});
