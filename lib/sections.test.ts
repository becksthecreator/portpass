import { describe, expect, it } from "vitest";
import { categoryLabel } from "@/app/_components/blocks/categoryLabel";
import { isReservedSlug, isValidSlug } from "@/lib/reservedSlugs";
import { SECTIONS, isSectionSlug, sectionName } from "./sections";

// The compiled mirror (migration 202610280017 adds the rows; the
// integration test checks the two match). These are the checks that need
// no database.
describe("sections: a home for every kind of business", () => {
  const subsOf = (slug: string) => SECTIONS.find((s) => s.slug === slug)!.subsections.map((c) => c.slug as string);

  it("Services has Cleaning & Pressure Washing, after its first two", () => {
    expect(subsOf("services")).toEqual(["photography", "phone-tech-repair", "cleaning-pressure-washing"]);
  });

  it("Entertainment is unchanged: Performing Arts lives under Education & Tutoring", () => {
    expect(subsOf("entertainment")).toEqual(["events", "djs", "sound-equipment", "party-rentals", "photo-booths"]);
  });

  it("Education & Tutoring has a label before it is shown, so a tutor's card never shows a raw slug", () => {
    expect(categoryLabel("education")).toBe("Education & Tutoring");
  });

  it("Sports & Fitness is unchanged (Futprep's section)", () => {
    expect(subsOf("sports-fitness")).toEqual(["football-soccer", "basketball", "swimming", "tennis", "golf", "sailing", "strength-conditioning", "boxing-martial-arts", "studios"]);
    expect(sectionName("sports-fitness")).toBe("Sports & Fitness");
  });

  it("every slug is valid and unique across the whole table, and no subsection shadows a reserved page", () => {
    const all = SECTIONS.flatMap((s) => [s.slug as string, ...s.subsections.map((c) => c.slug as string)]);
    expect(new Set(all).size).toBe(all.length);
    for (const slug of all) expect(isValidSlug(slug)).toBe(true);
    for (const section of SECTIONS) {
      for (const sub of section.subsections) expect(isReservedSlug(sub.slug, "second")).toBe(false);
    }
  });

  it("every section has a label, so a business card never shows a raw slug", () => {
    for (const section of SECTIONS) {
      expect(isSectionSlug(section.slug)).toBe(true);
      expect(categoryLabel(section.slug)).not.toBe(section.slug);
    }
    expect(categoryLabel("services")).toBe("Services");
  });

  it("section lines are plain copy", () => {
    for (const section of SECTIONS) expect(section.line).not.toMatch(/platform|solution|saas|card payment/i);
  });
});
