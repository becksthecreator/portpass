// Photos on a booking request and the business's quote (29 Nov 2026): the
// rules, with no database and no server imports, shared by the routes, the
// screens, the emails and the tests.
//
// A customer asking for a job can add up to 5 photos of it. The business
// sends back a quote, a price and a day. The customer accepts it, which
// confirms the booking at that price, or declines it, which closes the
// request. Nothing is charged: the business asks for the money afterwards
// with a payment request, paid to it directly by cash or bank transfer.
import { isClockTime, isIsoDay, lastBookableDay, type BookingStatus } from "./rules";

// "180", "180.50", "$1,200" -> cents; null if it isn't an amount.
export function dollarsToCents(value: unknown): number | null {
  const raw = typeof value === "number" ? String(value) : typeof value === "string" ? value.replace(/[$,\s]/g, "") : "";
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(raw)) return null;
  return Math.round(Number(raw) * 100);
}

// ---- photos ------------------------------------------------------------------------

export const MAX_BOOKING_PHOTOS = 5;
export const REQUEST_PHOTOS_BUCKET = "request-photos";
// One photo per upload. The page makes a phone's photo smaller before it is
// sent; a photo it can't read (an iPhone's HEIC in some browsers) is sent as
// it is, and the server converts it, if it fits in one request.
export const BOOKING_PHOTO_UPLOAD_BYTES = 3_500_000;
// A signed link to a photo works for 10 minutes: long enough to look, and a
// forwarded screen's links soon stop working.
export const PHOTO_LINK_SECONDS = 600;
// Removed 90 days after the request is done, declined or cancelled.
export const PHOTO_RETENTION_DAYS = 90;
// And in any case 180 days after upload, whatever the request's state.
export const PHOTO_MAX_AGE_DAYS = 180;

export function bookingPhotoPath(organizationId: number, bookingId: number, random: string): string {
  if (!/^[a-f0-9]{32}$/.test(random)) throw new Error("BAD_PHOTO_NAME");
  return `org/${organizationId}/requests/${bookingId}/${random}.jpg`;
}

// The customer adds photos while nobody has answered, and never for an
// offering for under-18s (no photos of children).
export function canAddPhotos(input: { status: BookingStatus; forChildren: boolean; photoCount: number; quoteSent: boolean }): boolean {
  return input.status === "new" && !input.forChildren && !input.quoteSent && input.photoCount < MAX_BOOKING_PHOTOS;
}

// ---- the quote ---------------------------------------------------------------------

export type Quote = { cents: number; date: string; time: string | null; note: string; sentAt: string; answer: "accepted" | "declined" | null };

export type QuoteState = "none" | "waiting" | "accepted" | "declined";

export function quoteState(quote: Quote | null): QuoteState {
  if (!quote) return "none";
  return quote.answer ?? "waiting";
}

// The business sends (or re-sends) a quote while the request is new and the
// customer hasn't answered the last one.
export function canSendQuote(status: BookingStatus, quote: Quote | null): boolean {
  return status === "new" && (quote === null || quote.answer === null);
}

// The customer answers a quote that is waiting on a request still new.
export function canAnswerQuote(status: BookingStatus, quote: Quote | null): boolean {
  return status === "new" && quote !== null && quote.answer === null;
}

export const QUOTE_NOTE_MAX = 500;
export const QUOTE_MAX_CENTS = 10_000_000;

export type QuoteInput = { cents: number; date: string; time: string | null; note: string };
export type ParsedQuote = { ok: true; value: QuoteInput } | { ok: false; error: string; field: "price" | "date" | "time" | "note" };

// What the business typed: a price in dollars ("180", "$180.50"), a day from
// today on, a time if they have one, and a short note.
export function parseQuoteInput(body: Record<string, unknown>, today: string): ParsedQuote {
  const cents = dollarsToCents(body.price);
  if (cents === null || cents <= 0 || cents > QUOTE_MAX_CENTS) return { ok: false, error: "Type the price in dollars, like 180 or 180.50.", field: "price" };
  const date = typeof body.date === "string" ? body.date.trim() : "";
  if (!isIsoDay(date)) return { ok: false, error: "Choose the day you can do it.", field: "date" };
  if (date < today) return { ok: false, error: "Choose today or a day after.", field: "date" };
  if (date > lastBookableDay(today)) return { ok: false, error: "Choose a day within the next two years.", field: "date" };
  const rawTime = typeof body.time === "string" ? body.time.trim() : "";
  if (rawTime && !isClockTime(rawTime)) return { ok: false, error: "Choose a time, or leave it blank.", field: "time" };
  const note = typeof body.note === "string" ? body.note.replace(/\r\n/g, "\n").trim() : "";
  if (note.length > QUOTE_NOTE_MAX) return { ok: false, error: `Keep the note under ${QUOTE_NOTE_MAX} letters.`, field: "note" };
  return { ok: true, value: { cents, date, time: rawTime || null, note } };
}

export const QUOTE_ANSWERS = ["accept", "decline"] as const;
export type QuoteAnswer = (typeof QUOTE_ANSWERS)[number];

export function isQuoteAnswer(value: unknown): value is QuoteAnswer {
  return typeof value === "string" && (QUOTE_ANSWERS as readonly string[]).includes(value);
}
