import { describe, expect, it } from "vitest";
import { consentText, isAdultRegistration, isOnlineClass, registrationMethods, registrationSteps } from "./business";

describe("who a registration is for", () => {
  it("is an adult's on an adults' programme, a child's on a children's one, and the registrant's answer on a mixed one", () => {
    expect(isAdultRegistration("adults", false)).toBe(true);
    expect(isAdultRegistration("children", true)).toBe(false);
    expect(isAdultRegistration("mixed", true)).toBe(true);
    expect(isAdultRegistration("mixed", false)).toBe(false);
  });

  it("never shows an adult the child or health steps", () => {
    expect(registrationSteps(true)).toEqual(["class", "you", "consent"]);
    expect(registrationSteps(false)).toEqual(["class", "you", "child", "health", "consent"]);
  });

  it("words the consent for the person giving it", () => {
    const adult = consentText("TEST Gym", true);
    expect(adult).toContain("I am 18 or older");
    expect(adult).not.toMatch(/child|health information|first aid/);
    const child = consentText("TEST Gym", false);
    expect(child).toContain("parent/legal guardian");
    expect(child).toContain("TEST Gym staff");
  });
});

describe("how a registration can be paid", () => {
  it("offers only what the business chose, of cash and bank transfer, and never a card", () => {
    expect(registrationMethods(["cash", "bank_transfer", "kanoo_wallet_manual"])).toEqual(["bank_transfer", "cash"]);
    expect(registrationMethods(["kanoo_wallet_manual"])).toEqual([]);
    expect(registrationMethods(["card", "cash"])).toEqual(["cash"]);
    expect(registrationMethods([])).toEqual([]);
  });
});

describe("an online class", () => {
  it("is one whose location starts with the word Online", () => {
    expect(isOnlineClass("Online")).toBe(true);
    expect(isOnlineClass(" online (Zoom) ")).toBe(true);
    expect(isOnlineClass("ONLINE")).toBe(true);
  });

  it("is not an in-person place, or a place that only mentions online", () => {
    expect(isOnlineClass("Lyford Cay International School")).toBe(false);
    expect(isOnlineClass("Onlineville Community Centre")).toBe(false);
    expect(isOnlineClass("Nassau, with an online catch-up")).toBe(false);
    expect(isOnlineClass("")).toBe(false);
    expect(isOnlineClass(null)).toBe(false);
  });
});
