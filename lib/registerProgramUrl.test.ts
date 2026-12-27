import { describe, expect, it } from "vitest";
import { registerBrandName, registerHrefFor, registerTitleFor } from "./registerProgramUrl";

const kickers = { slug: "kickers", termId: 12, name: "Futprep Kickers", termName: "Term 2" };

describe("the register page's address and title follow the class picked", () => {
  it("moves ?program and ?term to the class picked, keeping everything else", () => {
    expect(registerHrefFor("https://portpassbahamas.com/futprep/register?program=lil-kickers&term=12&utm_source=ig", kickers))
      .toBe("/futprep/register?program=kickers&term=12&utm_source=ig");
    expect(registerHrefFor("https://portpassbahamas.com/futprep/register?flow=classic", kickers))
      .toBe("/futprep/register?flow=classic&program=kickers&term=12");
    expect(registerHrefFor("https://portpassbahamas.com/futprep/register", kickers)).toBe("/futprep/register?program=kickers&term=12");
  });

  it("titles the tab as the server does for that address", () => {
    expect(registerTitleFor(kickers)).toBe("Register | Futprep Kickers · Term 2");
  });

  it("names the class on the address in the header, or the business when it names none we know", () => {
    const names = { "lil-kickers": "Futprep Lil Kickers", kickers: "Futprep Kickers" };
    expect(registerBrandName("kickers", names, "Futprep Athletics")).toBe("Futprep Kickers");
    expect(registerBrandName("gone", names, "Futprep Athletics")).toBe("Futprep Athletics");
    expect(registerBrandName(null, names, "Futprep Athletics")).toBe("Futprep Athletics");
  });
});
