import { describe, expect, it, vi } from "vitest";

vi.mock("@/db/categories", () => ({ listSections: async () => [] }));
vi.mock("@/db/organizations", () => ({ liveCountsByCategory: async () => new Map() }));

import { INDUSTRIES } from "./industries";
import { industryTree, OFF_SITE_SECTIONS } from "./navSections";
import type { NavSection } from "@/app/_components/SiteNav";

const sports: NavSection = {
  slug: "sports-fitness",
  name: "Sports & Fitness",
  href: "/sports-fitness",
  live: 2,
  subsections: [
    { slug: "football-soccer", name: "Football / Soccer", href: "/sports-fitness/football-soccer", live: 1 },
    { slug: "golf", name: "Golf", href: "/sports-fitness/golf", live: 0 },
  ],
};

describe("Browse by industry", () => {
  it("lists all 16 industries, in order, live or not", () => {
    const tree = industryTree([sports]);
    expect(tree.map((item) => item.name)).toEqual(INDUSTRIES.map((industry) => industry.name));
  });

  it("an industry with a live section opens it, with only its live subsections", () => {
    const item = industryTree([sports]).find((entry) => entry.slug === "sports-fitness")!;
    expect(item).toMatchObject({ name: "Sports & fitness", href: "/sports-fitness", live: 2 });
    expect(item.subsections.map((sub) => sub.slug)).toEqual(["football-soccer"]);
  });

  it("an industry with nothing live opens its own 'Be the first' page", () => {
    const tree = industryTree([{ ...sports, live: 0 }]);
    expect(tree.find((entry) => entry.slug === "sports-fitness")).toMatchObject({ href: "/industries/sports-fitness", live: 0, subsections: [] });
    expect(tree.find((entry) => entry.slug === "food-drink")).toMatchObject({ href: "/industries/food-drink", live: 0 });
  });

  it("never links a section whose pages leave the site (weddings, a switched-off Shop)", () => {
    const weddings: NavSection = { slug: "weddings", name: "Weddings", href: "/weddings", live: 1, subsections: [] };
    const shop: NavSection = { slug: "shop", name: "Shop", href: "/shop", live: 3, subsections: [] };
    const tree = industryTree([weddings, shop], ["weddings", "shop"]);
    expect(tree.find((entry) => entry.slug === "events-weddings")?.href).toBe("/industries/events-weddings");
    expect(tree.find((entry) => entry.slug === "retail-brands")?.href).toBe("/industries/retail-brands");
  });

  it("Events & weddings opens /weddings: Bahamas Weddings By The Sea has its PortPass page again", () => {
    expect(OFF_SITE_SECTIONS).not.toContain("weddings");
    const weddings: NavSection = { slug: "weddings", name: "Weddings", href: "/weddings", live: 1, subsections: [] };
    expect(industryTree([weddings]).find((entry) => entry.slug === "events-weddings")).toMatchObject({ name: "Events & weddings", href: "/weddings", live: 1 });
  });

  it("keeps a section when its count is unknown (a database hiccup)", () => {
    expect(industryTree([{ ...sports, live: null }]).find((entry) => entry.slug === "sports-fitness")?.href).toBe("/sports-fitness");
  });
});
