import { describe, expect, it } from "vitest";
import { FUTPREP_PORTPASS_URL } from "@/lib/futprepOffSite";
import { absoluteUrl } from "@/lib/seo/jsonLd";
import { directoryHref, ownPageElsewhere } from "./directoryHref";

describe("directoryHref", () => {
  it("opens Futprep's PortPass page (8 Dec 2026: every business has its own PortPass page)", () => {
    expect(directoryHref("futprep", "sports-fitness")).toBe("/sports-fitness/futprep-athletics");
    expect(absoluteUrl(directoryHref("futprep", "sports-fitness"))).toBe(FUTPREP_PORTPASS_URL);
  });

  it("keeps the other pages on PortPass", () => {
    expect(directoryHref("bahamas-weddings", "weddings")).toBe("/weddings/bahamas-weddings-by-the-sea");
    expect(directoryHref("carv-performance", "sports-fitness")).toBe("/sports-fitness/carv-performance");
    expect(directoryHref("no-section", null)).toBe("/no-section");
  });

  it("sends a generic address to the business's own page, and leaves its own page alone", () => {
    expect(ownPageElsewhere("bahamas-weddings", "weddings", "/weddings/bahamas-weddings")).toBe("/weddings/bahamas-weddings-by-the-sea");
    expect(ownPageElsewhere("futprep", "sports-fitness", "/sports-fitness/futprep")).toBe("/sports-fitness/futprep-athletics");
    expect(ownPageElsewhere("tyras-tutoring", "education", "/education/tyras-tutoring")).toBeNull();
  });
});
