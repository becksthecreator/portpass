import { describe, expect, it } from "vitest";
import { looksLikeUnsubscribeToken, parsePromotionChoice, promotionEmailParts, PROMOTIONS_WORDING, unsubscribeUrl } from "./promotions";

const TOKEN = "a".repeat(64);

describe("offers and news choice", () => {
  it("is a no unless the box sent true", () => {
    expect(parsePromotionChoice(undefined)).toEqual({ email: false, text: false });
    expect(parsePromotionChoice("yes")).toEqual({ email: false, text: false });
    expect(parsePromotionChoice({ email: "true", text: 1 })).toEqual({ email: false, text: false });
    expect(parsePromotionChoice({ email: true })).toEqual({ email: true, text: false });
    expect(parsePromotionChoice({ email: true, text: true, extra: true })).toEqual({ email: true, text: true });
  });

  it("asks in the approved words, with a version", () => {
    expect(PROMOTIONS_WORDING.question).toBe("Send me offers and news from PortPass");
    expect(PROMOTIONS_WORDING.version).toBeGreaterThan(0);
  });
});

describe("every offers email", () => {
  it("carries a one-click List-Unsubscribe header and a visible link", () => {
    const parts = promotionEmailParts(TOKEN, "https://portpass.test");
    expect(parts.headers["List-Unsubscribe"]).toBe(`<https://portpass.test/api/promotions/unsubscribe?t=${TOKEN}>`);
    expect(parts.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(parts.footerHtml).toContain(`href="https://portpass.test/unsubscribe?t=${TOKEN}"`);
    expect(parts.footerHtml).toMatch(/no sign-in needed/);
  });

  it("links to the live site by default", () => {
    expect(unsubscribeUrl(TOKEN)).toBe(`https://portpassbahamas.com/unsubscribe?t=${TOKEN}`);
  });
});

describe("unsubscribe tokens", () => {
  it("are 64 lower-case hex characters", () => {
    expect(looksLikeUnsubscribeToken(TOKEN)).toBe(true);
    expect(looksLikeUnsubscribeToken("A".repeat(64))).toBe(false);
    expect(looksLikeUnsubscribeToken("a".repeat(63))).toBe(false);
    expect(looksLikeUnsubscribeToken(`${"a".repeat(60)}' or`)).toBe(false);
    expect(looksLikeUnsubscribeToken(null)).toBe(false);
  });
});
