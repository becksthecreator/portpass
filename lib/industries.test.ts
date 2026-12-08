import { describe, expect, it } from "vitest";
import { INDUSTRIES, industryBySlug } from "./industries";

describe("the 16 industries", () => {
  it("are the approved names, in order", () => {
    expect(INDUSTRIES.map((i) => i.name)).toEqual([
      "Tourism & hospitality", "Financial services", "Real estate & construction", "Food & drink",
      "Retail & Bahamian brands", "Health & medical", "Beauty & wellness", "Sports & fitness",
      "Education & tutoring", "Events & weddings", "Tours, boats & water sports", "Marine, fishing & agriculture",
      "Transport & logistics", "Legal & professional", "Arts & entertainment", "Home & trade services",
    ]);
  });

  it("have unique, URL-safe slugs", () => {
    expect(new Set(INDUSTRIES.map((i) => i.slug)).size).toBe(16);
    for (const { slug } of INDUSTRIES) expect(slug).toMatch(/^[a-z]+(-[a-z]+)*$/);
    expect(industryBySlug("food-drink")?.name).toBe("Food & drink");
    expect(industryBySlug("nope")).toBeNull();
  });
});
