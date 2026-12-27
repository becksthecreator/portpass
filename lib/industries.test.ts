import { describe, expect, it } from "vitest";
import { INDUSTRIES, industryBySlug } from "./industries";

describe("the 16 industries", () => {
  it("are the approved names, in order", () => {
    expect(INDUSTRIES.map((i) => i.name)).toEqual([
      "Tourism & hospitality", "Financial services", "Real estate & construction", "Food & drink",
      "Retail & Bahamian brands", "Health & medical", "Beauty & wellness", "Sports & fitness",
      "Education & tutoring", "Events & weddings", "Tours, boats & water sports", "Marine, fishing & agriculture",
      "Transport & logistics", "Legal & professional services", "Arts, culture & entertainment", "Home & trade services",
    ]);
  });

  it("have unique, URL-safe slugs", () => {
    expect(new Set(INDUSTRIES.map((i) => i.slug)).size).toBe(16);
    for (const { slug } of INDUSTRIES) expect(slug).toMatch(/^[a-z]+(-[a-z]+)*$/);
    expect(industryBySlug("food-drink")?.name).toBe("Food & drink");
    expect(industryBySlug("nope")).toBeNull();
  });
});

describe("search by everyday words", () => {
  it("finds Events & weddings for 'wedding'", async () => {
    const { industriesMatching } = await import("./industries");
    expect(industriesMatching(["wedding"]).map((i) => i.slug)).toEqual(["events-weddings"]);
    expect(industriesMatching(["weddings"]).map((i) => i.slug)).toEqual(["events-weddings"]);
    expect(industriesMatching(["plumber"]).map((i) => i.slug)).toEqual(["home-trade-services"]);
    expect(industriesMatching(["food"]).map((i) => i.slug)).toContain("food-drink");
    expect(industriesMatching([])).toEqual([]);
    expect(industriesMatching(["zzzz"])).toEqual([]);
  });
});

describe("helper lines (Adon's fix 2)", () => {
  it("every industry has one short line, ending with a full stop", () => {
    for (const { helper } of INDUSTRIES) {
      expect(helper.length).toBeGreaterThan(10);
      expect(helper.length).toBeLessThanOrEqual(60);
      expect(helper.endsWith(".")).toBe(true);
    }
  });
});
