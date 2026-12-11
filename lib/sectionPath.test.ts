import { describe, expect, it } from "vitest";
import { sectionForPath } from "./sectionPath";

const sections = [
  { slug: "sports-fitness", isVisible: true, subcategories: [{ slug: "football-soccer", isVisible: true }, { slug: "padel", isVisible: false }] },
  { slug: "education", isVisible: false, subcategories: [{ slug: "tutoring", isVisible: true }] },
];

describe("a /{section}/{slug} path", () => {
  it("opens a shown subsection", () => {
    expect(sectionForPath(sections, "sports-fitness", "football-soccer")?.subcategory?.slug).toBe("football-soccer");
  });

  it("gives no page for a hidden subsection of a shown section", () => {
    expect(sectionForPath(sections, "sports-fitness", "padel")).toMatchObject({ subcategory: null });
  });

  it("keeps a hidden section, so a business filed under it has its page, but never its subsections", () => {
    const found = sectionForPath(sections, "education", "tyras-tutoring");
    expect(found?.section.slug).toBe("education");
    expect(found?.subcategory).toBeNull();
    expect(sectionForPath(sections, "education", "tutoring")?.subcategory).toBeNull();
  });

  it("knows nothing of a section that doesn't exist", () => {
    expect(sectionForPath(sections, "nowhere", "x")).toBeNull();
  });
});
