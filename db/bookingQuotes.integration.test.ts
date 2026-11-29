import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/bookings/route";
import { POST as customerPost } from "@/app/api/bookings/[token]/route";
import { POST as photoPost } from "@/app/api/bookings/[token]/photos/route";
import { sendEmail } from "@/lib/email";
import { answerQuoteByCustomer, changeBookingStatus, getBooking, getPublicBooking, prefillFromBooking, sendQuote } from "./bookingRequests";

// Photos on a booking request and the business's quote (29 Nov 2026),
// against CI's local Supabase stack. A TEST business is asked for a job,
// sends a quote, replaces it, and the customer accepts or declines; an old
// page can't answer a newer quote, and another business can't quote at all.
// The photo rules are checked in the database itself (the stack runs with
// storage off, so rows are written directly with made-up paths). No email
// leaves: sendEmail is replaced, and every address is on the reserved test
// domain anyway. Every row is "TEST — delete" and removed with its business.
vi.mock("@/lib/email", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/email")>()), sendEmail: vi.fn(async () => "sent" as const) }));

const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
const TAG = crypto.randomUUID().slice(0, 6);
const SLUG = `test-delete-wash-${TAG}`;
const OTHER_SLUG = `test-delete-wash-other-${TAG}`;
const WASH = `driveway-${TAG}`;
const KIDS = `kids-class-${TAG}`;
const ACTOR = { userId: null, name: "TEST delete Owner" };
let orgId = 0;
let otherOrgId = 0;
let ip = 0;

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Nassau" });
const email = () => `quote-${crypto.randomUUID().slice(0, 8)}@test.portpass.local`;
const hex = () => crypto.randomUUID().replace(/-/g, "");

async function ask(over: Record<string, unknown> = {}) {
  ip += 1;
  const response = await POST(
    new Request("https://portpass.test/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": `10.29.0.${ip}` },
      body: JSON.stringify({ organizationSlug: SLUG, offeringSlug: WASH, requestedDate: day(10), requestedTime: "", durationOrQty: "2", locationText: "TEST delete, Cable Beach", notes: "TEST — delete.", customerName: "TEST delete Customer", customerPhone: "242-555-0162", customerEmail: email(), ...over }),
    }),
  );
  const data = (await response.json()) as { bookingUrl?: string; error?: string };
  if (response.status !== 201) throw new Error(`Expected 201, got ${response.status}: ${data.error}`);
  const token = data.bookingUrl!.split("/").pop()!;
  const { data: row } = await db.from("booking_requests").select("id").eq("public_token", token).single();
  return { token, id: Number(row!.id) };
}

const quote = (over: Partial<{ cents: number; date: string; time: string | null; note: string }> = {}) => ({ cents: 18000, date: day(5), time: "09:00", note: "TEST — driveway and front wall.", ...over });

function answer(token: string, action: string, quoteSentAt: unknown) {
  ip += 1;
  return customerPost(new Request(`https://portpass.test/api/bookings/${token}`, { method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": `10.29.1.${ip}` }, body: JSON.stringify({ action, quoteSentAt }) }), { params: Promise.resolve({ token }) });
}

function sendPhoto(token: string) {
  ip += 1;
  const form = new FormData();
  form.append("photo", new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])], { type: "image/jpeg" }), "photo.jpg");
  return photoPost(new Request(`https://portpass.test/api/bookings/${token}/photos`, { method: "POST", headers: { "x-forwarded-for": `10.29.2.${ip}` }, body: form }), { params: Promise.resolve({ token }) });
}

const photoRow = (bookingId: number, org = orgId, path?: string) => ({ booking_request_id: bookingId, organization_id: org, storage_path: path ?? `org/${org}/requests/${bookingId}/${hex()}.jpg`, width: 800, height: 600, bytes: 1000 });

beforeAll(async () => {
  const business = (extra: Record<string, unknown>) => ({ primary_category: "entertainment", status: "approved", one_liner: "TEST — delete.", brand_color: "#0E7C86", ...extra });
  const { data: orgs, error } = await db
    .from("organizations")
    .insert([business({ name: `TEST delete ${TAG} Wash`, slug: SLUG }), business({ name: `TEST delete ${TAG} Other`, slug: OTHER_SLUG })])
    .select("id,slug");
  if (error || !orgs) throw new Error(`Could not seed the TEST businesses: ${error?.message}`);
  orgId = Number(orgs.find((o) => o.slug === SLUG)!.id);
  otherOrgId = Number(orgs.find((o) => o.slug === OTHER_SLUG)!.id);
  const offering = (slug: string, extra: Record<string, unknown> = {}) => ({ organization_id: orgId, type: "service", slug, name: `TEST ${slug}`, price_cents: 15000, price_unit: "per_hour", is_published: true, ...extra });
  const { error: offeringError } = await db.from("offerings").insert([offering(WASH), offering(KIDS, { price_unit: "per_child", price_cents: 2500, age_min: 4, age_max: 12 })]);
  if (offeringError) throw new Error(`Could not seed the TEST offerings: ${offeringError.message}`);
  const live = await db.from("organizations").update({ is_published: true, status: "live" }).eq("id", orgId);
  if (live.error) throw new Error(`Could not publish the TEST business: ${live.error.message}`);
});

afterAll(async () => {
  for (const id of [orgId, otherOrgId].filter(Boolean)) {
    await db.from("organizations").update({ is_published: false }).eq("id", id);
    await db.from("booking_request_photos").delete().eq("organization_id", id);
    await db.from("booking_requests").delete().eq("organization_id", id);
    await db.from("offerings").delete().eq("organization_id", id);
    await db.from("organization_payment_settings").delete().eq("organization_id", id);
    await db.from("audit_log").delete().eq("organization_id", id);
    const { error } = await db.from("organizations").delete().eq("id", id);
    expect(error).toBeNull();
  }
});

describe("the business's quote", () => {
  it("is sent on a new request, replaced while unanswered, and accepting it confirms the booking at that price and day", async () => {
    const { token, id } = await ask();
    const first = await sendQuote(orgId, id, quote(), ACTOR);
    expect(first.replaced).toBe(false);
    expect(first.booking.quote).toMatchObject({ cents: 18000, date: day(5), time: "09:00", answer: null });
    const second = await sendQuote(orgId, id, quote({ cents: 21000, date: day(6), time: null }), ACTOR);
    expect(second.replaced).toBe(true);
    const view = await getPublicBooking(token);
    expect(view?.booking.quote).toMatchObject({ cents: 21000, date: day(6), answer: null });

    const response = await answer(token, "accept_quote", second.booking.quote!.sentAt);
    expect(response.status).toBe(200);
    const after = await getBooking(orgId, id);
    expect(after).toMatchObject({ status: "confirmed", priceCents: 21000, priceUnit: null, requestedDate: day(6), requestedTime: null });
    expect(after?.quote?.answer).toBe("accepted");
    // The customer is told it's confirmed; the owners that it was accepted.
    await vi.waitFor(() => expect(vi.mocked(sendEmail).mock.calls.some(([m]) => m.log?.template === "booking_request_confirmed")).toBe(true));
    // A payment request starts from the whole quote, once.
    expect((await prefillFromBooking(orgId, id))?.line).toMatchObject({ qty: 1, unitCents: 21000 });
    // Once accepted it can't be quoted again or answered again.
    await expect(sendQuote(orgId, id, quote(), ACTOR)).rejects.toThrow("CONFLICT");
    expect((await answer(token, "decline_quote", second.booking.quote!.sentAt)).status).toBe(409);
  });

  it("an old page can't answer a newer quote", async () => {
    const { token, id } = await ask();
    const first = await sendQuote(orgId, id, quote(), ACTOR);
    await sendQuote(orgId, id, quote({ cents: 25000 }), ACTOR);
    expect((await answerQuoteByCustomer(token, "accept", first.booking.quote!.sentAt)).outcome).toBe("closed");
    expect((await getBooking(orgId, id))?.status).toBe("new");
    expect((await answer(token, "accept_quote", "not a time")).status).toBe(400);
  });

  it("declining closes the request as cancelled by the customer", async () => {
    const { token, id } = await ask();
    const sent = await sendQuote(orgId, id, quote(), ACTOR);
    expect((await answer(token, "decline_quote", sent.booking.quote!.sentAt)).status).toBe(200);
    const after = await getBooking(orgId, id);
    expect(after).toMatchObject({ status: "cancelled", priceCents: 15000 });
    expect(after?.quote?.answer).toBe("declined");
  });

  it("another business can't quote on this one's request, and nothing is quoted once it's answered", async () => {
    const { id } = await ask();
    await expect(sendQuote(otherOrgId, id, quote(), ACTOR)).rejects.toThrow("NOT_FOUND");
    await changeBookingStatus(orgId, id, "decline", ACTOR, "TEST — fully booked");
    await expect(sendQuote(orgId, id, quote(), ACTOR)).rejects.toThrow("CONFLICT");
  });

  it("a business Confirm or Decline while a quote waits takes the quote away", async () => {
    const { token, id } = await ask();
    const sent = await sendQuote(orgId, id, quote(), ACTOR);
    const confirmed = await changeBookingStatus(orgId, id, "confirm", ACTOR);
    expect(confirmed.quote).toBeNull();
    expect(confirmed.priceCents).toBe(15000);
    expect((await answerQuoteByCustomer(token, "accept", sent.booking.quote!.sentAt)).outcome).toBe("closed");
  });

  it("re-opening a request clears its old quote", async () => {
    const { token, id } = await ask();
    const sent = await sendQuote(orgId, id, quote(), ACTOR);
    await answerQuoteByCustomer(token, "accept", sent.booking.quote!.sentAt);
    await changeBookingStatus(orgId, id, "done", ACTOR);
    const reopened = await changeBookingStatus(orgId, id, "reopen", ACTOR);
    expect(reopened.status).toBe("new");
    expect(reopened.quote).toBeNull();
  });

  it("the database refuses half a quote, or an answer without one", async () => {
    const { id } = await ask();
    expect((await db.from("booking_requests").update({ quote_cents: 100 }).eq("id", id)).error).not.toBeNull();
    expect((await db.from("booking_requests").update({ quote_answer: "accepted", quote_answered_at: new Date().toISOString() }).eq("id", id)).error).not.toBeNull();
  });
});

describe("photos on a request", () => {
  it("at most 5, only on a new request, only under its own business and folder", async () => {
    const { id } = await ask();
    for (let i = 0; i < 5; i += 1) expect((await db.from("booking_request_photos").insert(photoRow(id))).error).toBeNull();
    const sixth = await db.from("booking_request_photos").insert(photoRow(id));
    expect(sixth.error?.message).toContain("BOOKING_PHOTOS_FULL");

    const other = await ask();
    expect((await db.from("booking_request_photos").insert(photoRow(other.id, otherOrgId, `org/${otherOrgId}/requests/${other.id}/${hex()}.jpg`))).error?.message).toContain("BOOKING_PHOTO_WRONG_REQUEST");
    expect((await db.from("booking_request_photos").insert(photoRow(other.id, orgId, `org/${orgId}/requests/${id}/${hex()}.jpg`))).error?.message).toContain("BOOKING_PHOTO_WRONG_REQUEST");
    expect((await db.from("booking_request_photos").insert(photoRow(other.id, orgId, `org/${orgId}/requests/${other.id}/../x.jpg`))).error).not.toBeNull();

    await changeBookingStatus(orgId, other.id, "confirm", ACTOR);
    expect((await db.from("booking_request_photos").insert(photoRow(other.id))).error?.message).toContain("BOOKING_PHOTO_CLOSED");
  });

  it("the database itself refuses photos on an under-18s request, or once a quote is sent", async () => {
    const kids = await ask({ offeringSlug: KIDS, childFirstName: "TEST", guardianConfirmed: true });
    expect((await db.from("booking_request_photos").insert(photoRow(kids.id))).error?.message).toContain("BOOKING_PHOTO_CHILD");
    const { id } = await ask();
    await sendQuote(orgId, id, quote(), ACTOR);
    expect((await db.from("booking_request_photos").insert(photoRow(id))).error?.message).toContain("BOOKING_PHOTO_CLOSED");
  });

  it("a photo is never moved or rewritten", async () => {
    const { id } = await ask();
    const { data } = await db.from("booking_request_photos").insert(photoRow(id)).select("id").single();
    expect((await db.from("booking_request_photos").update({ width: 1 }).eq("id", data!.id)).error?.message).toContain("BOOKING_PHOTO_FROZEN");
  });

  it("the customer's link refuses photos on an under-18s request, an answered one, or a bad link", async () => {
    const kids = await ask({ offeringSlug: KIDS, childFirstName: "TEST", guardianConfirmed: true });
    expect((await sendPhoto(kids.token)).status).toBe(403);
    const { token, id } = await ask();
    await sendQuote(orgId, id, quote(), ACTOR);
    expect((await sendPhoto(token)).status).toBe(409);
    expect((await sendPhoto("0".repeat(40))).status).toBe(404);
    expect((await db.from("booking_request_photos").select("id", { count: "exact", head: true }).eq("booking_request_id", id)).count).toBe(0);
  });

  it("a browser can't read the photos table", async () => {
    const browser = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY ?? "", { auth: { persistSession: false, autoRefreshToken: false } });
    const read = await browser.from("booking_request_photos").select("id").limit(1);
    expect(read.data ?? []).toEqual([]);
  });
});
