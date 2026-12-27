import { describe, expect, it } from "vitest";
import { BUSINESS_KINDS, kindForSection, OTHER_MAX, resolveBusinessKind } from "./businessKinds";
import { INDUSTRIES } from "./industries";
import { isSectionSlug } from "./sections";

describe("resolveBusinessKind", () => {
  it("takes one of the 16 industries, with its section where there is one", () => {
    expect(resolveBusinessKind("sports-fitness", "")).toEqual({ ok: true, section: "sports-fitness", activityType: "Sports & fitness" });
    expect(resolveBusinessKind("tours-boats-water-sports", "ignored")).toEqual({ ok: true, section: "tours", activityType: "Tours, boats & water sports" });
    expect(resolveBusinessKind("financial-services", "")).toEqual({ ok: true, section: null, activityType: "Financial services" });
  });

  it("still takes the kinds an older page sends", () => {
    expect(resolveBusinessKind("salon-beauty", "")).toEqual({ ok: true, section: null, activityType: "Beauty & wellness" });
    expect(resolveBusinessKind("venue", "")).toMatchObject({ ok: true, section: "venues" });
    expect(resolveBusinessKind("shop", "")).toMatchObject({ ok: true, section: "shop", activityType: "Retail & Bahamian brands" });
  });

  it("'My industry isn't listed' needs a few words, tidied and capped", () => {
    expect(resolveBusinessKind("other", "")).toMatchObject({ ok: false });
    expect(resolveBusinessKind("other", " x ")).toMatchObject({ ok: false });
    expect(resolveBusinessKind("other", "  Food   truck ")).toEqual({ ok: true, section: null, activityType: "Other: Food truck" });
    const long = resolveBusinessKind("other", "a".repeat(500));
    expect(long.ok && long.activityType.length).toBe("Other: ".length + OTHER_MAX);
  });

  it("refuses anything else", () => {
    expect(resolveBusinessKind("crypto", "")).toMatchObject({ ok: false, error: expect.stringMatching(/industry/i) });
    expect(resolveBusinessKind("", "")).toMatchObject({ ok: false });
  });

  it("a request with only a section (an older page) still works", () => {
    expect(resolveBusinessKind("", "", "venues")).toEqual({ ok: true, section: "venues", activityType: "Tourism & hospitality" });
    expect(resolveBusinessKind("", "", "crypto")).toMatchObject({ ok: false });
    expect(resolveBusinessKind("salon-beauty", "", "venues")).toMatchObject({ ok: true, section: null });
  });
});

describe("BUSINESS_KINDS", () => {
  it("is the 16 industries in order, then 'My industry isn't listed'", () => {
    expect(BUSINESS_KINDS.map((k) => k.label)).toEqual([...INDUSTRIES.map((i) => i.name), "My industry isn't listed"]);
    expect(BUSINESS_KINDS).toHaveLength(17);
    for (const kind of BUSINESS_KINDS) if (kind.section) expect(isSectionSlug(kind.section)).toBe(true);
    expect(new Set(BUSINESS_KINDS.map((k) => k.value)).size).toBe(BUSINESS_KINDS.length);
  });

  it("an old link that names a section picks its industry", () => {
    expect(kindForSection("venues")).toBe("tourism-hospitality");
    expect(kindForSection("sports-fitness")).toBe("sports-fitness");
    expect(kindForSection("nope")).toBe("");
    expect(kindForSection(null)).toBe("");
  });
});
