import { NextResponse } from "next/server";
import { getBookingBusiness, sendQuote } from "@/db/bookingRequests";
import { bodyOf, readJson } from "@/lib/api/body";
import { afterResponse } from "@/lib/afterResponse";
import { requireOrgRoleApi } from "@/lib/auth/guards";
import { createRateLimiter } from "@/lib/auth/rateLimit";
import { parseQuoteInput } from "@/lib/bookings/quote";
import { sendBookingQuote } from "@/lib/bookings/send";
import { nassauToday } from "@/lib/futprepTerms";

type Ctx = { params: Promise<{ id: string; bookingId: string }> };

const limited = createRateLimiter(60, 10 * 60_000);

// The fields this route reads, and no others (lib/api/body.ts).
const Body = bodyOf(["price", "date", "time", "note"]);

// The business sends a quote on a new booking request (29 Nov 2026): a
// price, a day and a short note. The customer is emailed a link to accept
// or decline it on their own page. Team members only; logged. Sending
// another before the customer answers replaces it. Nothing is charged: an
// accepted quote is a confirmed booking, and money is asked for afterwards
// with a payment request, paid to the business directly.
export async function POST(request: Request, ctx: Ctx) {
  const params = await ctx.params;
  const id = Number(params.id);
  const bookingId = Number(params.bookingId);
  if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(bookingId) || bookingId <= 0) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const auth = await requireOrgRoleApi(id, "org_staff");
  if (!auth.ok) return auth.response;
  if (limited(auth.session.userId)) return NextResponse.json({ error: "Too many quotes in a row. Wait a few minutes." }, { status: 429 });

  const read = await readJson(request, Body);
  if (!read.ok) return read.response;
  const body: Record<string, unknown> | null = read.value;
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const parsed = parseQuoteInput({ price: body.price, date: body.date, time: body.time, note: body.note }, nassauToday());
  if (!parsed.ok) return NextResponse.json({ error: parsed.error, field: parsed.field }, { status: 400 });

  try {
    const actor = { userId: auth.session.userId, name: auth.session.profile?.fullName?.trim() || auth.session.email || "Team member" };
    const { booking: before, replaced } = await sendQuote(id, bookingId, parsed.value, actor);
    const origin = new URL(request.url).origin;
    afterResponse(async () => {
      const business = await getBookingBusiness(id);
      if (!business || !before.quote) return;
      await sendBookingQuote(id, before.customerEmail, {
        business: { name: business.name, brandColor: business.brandColor, theme: business.theme },
        customerName: before.customerName,
        referenceCode: before.referenceCode,
        offeringName: before.offeringName,
        requestedDate: before.requestedDate,
        requestedTime: before.requestedTime,
        durationOrQty: before.durationOrQty,
        locationText: before.locationText,
        childFirstName: before.childFirstName,
        bookingUrl: `${origin}/booking/${before.token}`,
        quoteCents: before.quote.cents,
        quoteDate: before.quote.date,
        quoteTime: before.quote.time,
        quoteNote: before.quote.note,
        replaced,
      });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "NOT_FOUND") return NextResponse.json({ error: "Not found." }, { status: 404 });
    if (code === "CONFLICT") return NextResponse.json({ error: "This request has already changed. Refresh to see where it stands." }, { status: 409 });
    console.error("booking quote", code.slice(0, 80));
    return NextResponse.json({ error: "Could not send the quote." }, { status: 500 });
  }
}
