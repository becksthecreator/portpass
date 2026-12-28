import { describe, expect, it } from "vitest";
import type { FutprepAvailability } from "@/db/registrations";
import { AA, contrast } from "@/lib/businessTheme";
import { classesTheme, classFactsOf, classSteps, heroTitle, isClassesLayout, isOnlineLocation } from "./classesLayout";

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

  it("puts the business's name in the hero unless it gave a short headline", () => {
    expect(heroTitle("TEST Tutoring", {})).toEqual({ title: "TEST Tutoring", isName: true });
    expect(heroTitle("TEST Tutoring", { headline: " Biology, made clear. " })).toEqual({ title: "Biology, made clear.", isName: false });
    expect(heroTitle("TEST Tutoring", { headline: "x".repeat(81) }).isName).toBe(true);
    expect(heroTitle("TEST Tutoring", { headline: 7 }).isName).toBe(true);
  });

  it("calls a class online when its location starts with the word Online", () => {
    expect(isOnlineLocation("Online")).toBe(true);
    expect(isOnlineLocation(" online (Zoom)")).toBe(true);
    expect(isOnlineLocation("Onlineville Hall")).toBe(false);
    expect(isOnlineLocation("Lyford Cay")).toBe(false);
    expect(isOnlineLocation(null)).toBe(false);
  });

  it("says who a class is for: All ages for 0 to 99, Adults, or its age range", () => {
    const offer = (slug: string, over: Partial<FutprepAvailability>) => ({ slug, audience: "children", ageMin: 4, ageMax: 10, ageMinMonths: null, ageMaxMonths: null, ageLabel: "4–10", location: "TEST hall", ...over }) as FutprepAvailability;
    const facts = classFactsOf([
      offer("any", { ageMin: 0, ageMax: 99, ageLabel: "0–99", location: "Online" }),
      offer("grown", { audience: "adults", ageMin: 18, ageMax: 99 }),
      offer("kids", {}),
      offer("kids", { ageLabel: "a second term of the same class" }),
    ]);
    expect(facts).toEqual({ any: { ages: "All ages", online: true }, grown: { ages: "Adults", online: false }, kids: { ages: "Ages 4–10", online: false } });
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
