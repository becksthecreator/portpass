import { describe, expect, it } from "vitest";
import { bookingPhotoPath, canAddPhotos, canAnswerQuote, canSendQuote, dollarsToCents, isQuoteAnswer, MAX_BOOKING_PHOTOS, parseQuoteInput, quoteState, type Quote } from "./quote";

const waiting: Quote = { cents: 18000, date: "2026-12-05", time: null, note: "", sentAt: "2026-11-29T15:00:00.000Z", answer: null };

describe("photos on a booking request", () => {
  it("are taken while the request is new, up to 5, and never for an offering for under-18s", () => {
    expect(canAddPhotos({ status: "new", forChildren: false, photoCount: 0, quoteSent: false })).toBe(true);
    expect(canAddPhotos({ status: "new", forChildren: false, photoCount: MAX_BOOKING_PHOTOS - 1, quoteSent: false })).toBe(true);
    expect(canAddPhotos({ status: "new", forChildren: false, photoCount: MAX_BOOKING_PHOTOS, quoteSent: false })).toBe(false);
    expect(canAddPhotos({ status: "new", forChildren: true, photoCount: 0, quoteSent: false })).toBe(false);
    expect(canAddPhotos({ status: "confirmed", forChildren: false, photoCount: 0, quoteSent: false })).toBe(false);
    expect(canAddPhotos({ status: "cancelled", forChildren: false, photoCount: 0, quoteSent: false })).toBe(false);
  });

  it("stop once the business has quoted from them", () => {
    expect(canAddPhotos({ status: "new", forChildren: false, photoCount: 1, quoteSent: true })).toBe(false);
  });

  it("are filed under their own business and request, with a random name", () => {
    expect(bookingPhotoPath(7, 42, "a".repeat(32))).toBe(`org/7/requests/42/${"a".repeat(32)}.jpg`);
    expect(() => bookingPhotoPath(7, 42, "../../x")).toThrow();
    expect(() => bookingPhotoPath(7, 42, "A".repeat(32))).toThrow();
  });
});

describe("the business's quote", () => {
  const today = "2026-11-29";

  it("reads a price in dollars, a day from today on, an optional time and a note", () => {
    expect(parseQuoteInput({ price: "180", date: "2026-12-05", time: "", note: "  Driveway and walls.  " }, today)).toEqual({ ok: true, value: { cents: 18000, date: "2026-12-05", time: null, note: "Driveway and walls." } });
    expect(parseQuoteInput({ price: "$1,250.50", date: today, time: "09:30" }, today)).toEqual({ ok: true, value: { cents: 125050, date: today, time: "09:30", note: "" } });
  });

  it("refuses a missing or silly price, a past or made-up day, a bad time and a long note", () => {
    expect(parseQuoteInput({ price: "", date: "2026-12-05" }, today)).toMatchObject({ ok: false, field: "price" });
    expect(parseQuoteInput({ price: "0", date: "2026-12-05" }, today)).toMatchObject({ ok: false, field: "price" });
    expect(parseQuoteInput({ price: "abc", date: "2026-12-05" }, today)).toMatchObject({ ok: false, field: "price" });
    expect(parseQuoteInput({ price: "180.555", date: "2026-12-05" }, today)).toMatchObject({ ok: false, field: "price" });
    expect(parseQuoteInput({ price: "180", date: "2026-11-28" }, today)).toMatchObject({ ok: false, field: "date" });
    expect(parseQuoteInput({ price: "180", date: "2026-02-30" }, today)).toMatchObject({ ok: false, field: "date" });
    expect(parseQuoteInput({ price: "180", date: "2030-01-01" }, today)).toMatchObject({ ok: false, field: "date" });
    expect(parseQuoteInput({ price: "180", date: "2026-12-05", time: "25:00" }, today)).toMatchObject({ ok: false, field: "time" });
    expect(parseQuoteInput({ price: "180", date: "2026-12-05", note: "x".repeat(501) }, today)).toMatchObject({ ok: false, field: "note" });
  });

  it("is sent on a new request, and again only while the customer hasn't answered", () => {
    expect(canSendQuote("new", null)).toBe(true);
    expect(canSendQuote("new", waiting)).toBe(true);
    expect(canSendQuote("new", { ...waiting, answer: "accepted" })).toBe(false);
    expect(canSendQuote("confirmed", null)).toBe(false);
    expect(canSendQuote("cancelled", waiting)).toBe(false);
  });

  it("is answered once, while the request is still new", () => {
    expect(canAnswerQuote("new", waiting)).toBe(true);
    expect(canAnswerQuote("new", null)).toBe(false);
    expect(canAnswerQuote("new", { ...waiting, answer: "declined" })).toBe(false);
    expect(canAnswerQuote("confirmed", waiting)).toBe(false);
    expect(quoteState(null)).toBe("none");
    expect(quoteState(waiting)).toBe("waiting");
    expect(quoteState({ ...waiting, answer: "accepted" })).toBe("accepted");
    expect(isQuoteAnswer("accept")).toBe(true);
    expect(isQuoteAnswer("confirm")).toBe(false);
  });

  it("dollars to cents", () => {
    expect(dollarsToCents("35")).toBe(3500);
    expect(dollarsToCents(" $35.5 ")).toBe(3550);
    expect(dollarsToCents("-5")).toBeNull();
  });
});
