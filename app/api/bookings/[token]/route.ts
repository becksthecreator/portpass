import { NextResponse } from "next/server";
import { bodyOf, readJson } from "@/lib/api/body";
import { answerQuoteByCustomer, cancelBookingByCustomer, getBookingBusiness, isBookingToken } from "@/db/bookingRequests";
import { listOwnerEmails } from "@/db/business";
import { afterResponse } from "@/lib/afterResponse";
import { clientIp, createRateLimiter } from "@/lib/auth/rateLimit";
import type { QuoteAnswer } from "@/lib/bookings/quote";
import { sendBookingCancelledToOwners, sendBookingConfirmed, sendQuoteAnsweredToOwners } from "@/lib/bookings/send";

// @public-route: the customer's own link is what proves who they are.

type Ctx = { params: Promise<{ token: string }> };

const limited = createRateLimiter(6, 10 * 60_000);

// The customer cancels a booking request the business hasn't answered yet
// (brief 19, A5). After that the page offers the business's contact
// details instead. The business's owners are told by email.
// The fields this route reads, and no others (lib/api/body.ts).
// "accept_quote" / "decline_quote" (29 Nov 2026) answer the business's
// quote, named by when it was sent, so an old page can't answer a new one.
const Body = bodyOf(["action", "quoteSentAt"]);

async function answerQuote(request: Request, token: string, answer: QuoteAnswer, seenSentAt: unknown) {
  if (typeof seenSentAt !== "string" || !seenSentAt || Number.isNaN(Date.parse(seenSentAt))) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  try {
    const result = await answerQuoteByCustomer(token, answer, seenSentAt);
    if (result.outcome !== "answered") {
      if (result.outcome === "not_found") return NextResponse.json({ error: "This link isn't valid." }, { status: 404 });
      return NextResponse.json({ error: "This quote has changed or has already been answered. Refresh to see where it stands." }, { status: 409 });
    }
    const { booking } = result;
    const quote = booking.quote!;
    const origin = new URL(request.url).origin;
    afterResponse(async () => {
      const business = await getBookingBusiness(booking.organizationId);
      if (!business) return;
      const facts = {
        business: { name: business.name, brandColor: business.brandColor, theme: business.theme },
        customerName: booking.customerName,
        referenceCode: booking.referenceCode,
        offeringName: booking.offeringName,
        requestedDate: booking.requestedDate,
        requestedTime: booking.requestedTime,
        durationOrQty: booking.durationOrQty,
        locationText: booking.locationText,
        childFirstName: booking.childFirstName,
      };
      if (answer === "accept") await sendBookingConfirmed(business.id, booking.customerEmail, { ...facts, bookingUrl: `${origin}/booking/${booking.token}` });
      const owners = await listOwnerEmails(business.id).catch(() => [] as string[]);
      await sendQuoteAnsweredToOwners(business.id, owners, { ...facts, bookingsUrl: `${origin}/business/${business.slug}/bookings`, accepted: answer === "accept", quoteCents: quote.cents, quoteDate: quote.date, quoteTime: quote.time });
    });
    return NextResponse.json({ ok: true, status: booking.status });
  } catch (error) {
    console.error("booking quote answer", error instanceof Error ? error.message.slice(0, 80) : "");
    return NextResponse.json({ error: "Something went wrong. Try again." }, { status: 500 });
  }
}

export async function POST(request: Request, ctx: Ctx) {
  const { token } = await ctx.params;
  if (!isBookingToken(token)) return NextResponse.json({ error: "This link isn't valid." }, { status: 404 });
  if (limited(`${clientIp(request)}|${token}`)) return NextResponse.json({ error: "Too many tries. Wait a few minutes and try again." }, { status: 429 });
  const read = await readJson(request, Body);
  if (!read.ok) return read.response;
  const body: Record<string, unknown> = read.value;
  if (body.action === "accept_quote") return answerQuote(request, token, "accept", body.quoteSentAt);
  if (body.action === "decline_quote") return answerQuote(request, token, "decline", body.quoteSentAt);
  if (body.action !== "cancel") return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  try {
    const result = await cancelBookingByCustomer(token);
    if (result.outcome !== "cancelled") {
      if (result.outcome === "not_found") return NextResponse.json({ error: "This link isn't valid." }, { status: 404 });
      return NextResponse.json({ error: "This request has already been answered, so it can't be cancelled here. Contact the business." }, { status: 409 });
    }
    const { booking } = result;
    const origin = new URL(request.url).origin;
    afterResponse(async () => {
      const business = await getBookingBusiness(booking.organizationId);
      if (!business) return;
      const owners = await listOwnerEmails(business.id).catch(() => [] as string[]);
      await sendBookingCancelledToOwners(business.id, owners, {
        business: { name: business.name, brandColor: business.brandColor, theme: business.theme },
        customerName: booking.customerName,
        referenceCode: booking.referenceCode,
        offeringName: booking.offeringName,
        requestedDate: booking.requestedDate,
        requestedTime: booking.requestedTime,
        durationOrQty: booking.durationOrQty,
        locationText: booking.locationText,
        childFirstName: booking.childFirstName,
        bookingsUrl: `${origin}/business/${business.slug}/bookings`,
      });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("booking cancel", error instanceof Error ? error.message : "");
    return NextResponse.json({ error: "Something went wrong. Try again." }, { status: 500 });
  }
}
