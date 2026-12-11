import { describe, expect, it } from "vitest";
import { exploreListingsHref } from "./liveNow";

describe("the home page's Explore live listings button", () => {
  it("jumps to the live businesses under the search when there are any", () => {
    expect(exploreListingsHref(1)).toBe("#live-listings");
    expect(exploreListingsHref(2)).toBe("#live-listings");
  });

  it("jumps to the industries when nothing is live or the read failed", () => {
    expect(exploreListingsHref(0)).toBe("#chooser");
  });
});
