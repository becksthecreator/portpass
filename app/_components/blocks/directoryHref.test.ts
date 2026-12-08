import { describe, expect, it } from "vitest";
import { FUTPREP_PORTPASS_URL } from "@/lib/futprepOffSite";
import { absoluteUrl } from "@/lib/seo/jsonLd";
import { directoryHref } from "./directoryHref";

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
});
