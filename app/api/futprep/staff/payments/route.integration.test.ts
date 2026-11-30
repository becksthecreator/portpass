import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createFutprepPendingRegistration, ensureFutprepPilotData } from "@/db/registrations";
import { POST } from "./route";

// The PortPass owner acting as Futprep's CEO (no PIN session) records a
// payment: the payment must say who recorded it, never a blank actor.
// Against the local Supabase stack only; every row is "TEST — delete" and
// removed in afterAll. The PortPass session and the authenticator step are
// fakes; nothing is emailed (the receipt email is replaced below).
const OWNER_ID = crypto.randomUUID();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, getAll: () => [] }),
  headers: async () => new Headers(),
}));
vi.mock("@/lib/auth/session", () => ({
  getSession: async () => ({ userId: OWNER_ID, email: "test-owner@example.com", phone: null, profile: { fullName: "TEST Founder" }, memberships: [], platformRole: "platform_owner" }),
}));
vi.mock("@/lib/auth/admin", () => ({
  ADMIN_WINDOW_COOKIE: "pp_admin_since",
  adminStepUp: async () => ({ aal2: true, windowOpen: true, enrolled: true, factorId: "test" }),
  adminWindowStartedAt: () => null,
  currentApiCall: async () => null,
}));
vi.mock("@/lib/email", () => ({ sendFutprepPaymentRecordedEmail: vi.fn(async () => undefined) }));
vi.mock("@/lib/afterResponse", () => ({ afterResponse: vi.fn() }));

const db = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
const MARK = `TEST — delete ${crypto.randomUUID().slice(0, 6)}`;
const programIds: number[] = [];
let organizationId = 0;

beforeAll(async () => {
  await ensureFutprepPilotData();
  const { data: org } = await db().from("organizations").select("id").eq("slug", "futprep").single();
  organizationId = Number(org!.id);
});

afterAll(async () => {
  if (programIds.length) {
    // Payments go with their registrations (on delete cascade).
    expect((await db().from("registrations").delete().in("program_id", programIds)).error).toBeNull();
    expect((await db().from("programs").delete().in("id", programIds)).error).toBeNull();
  }
});

describe("a payment recorded by the PortPass owner", () => {
  it("stores the owner's name as who recorded it", async () => {
    const slug = `test-delete-owner-pay-${crypto.randomUUID().slice(0, 8)}`;
    const { data: program, error: programError } = await db()
      .from("programs")
      .insert({ organization_id: organizationId, slug, name: `${MARK} class`, program_type: "term", is_public: false, age_min: 4, age_max: 8, coed: true, location: "TEST field", day_of_week: "Saturday", start_time: "9:00 AM", end_time: "10:00 AM", capacity: 50, active: true })
      .select("id")
      .single();
    expect(programError).toBeNull();
    programIds.push(Number(program!.id));
    const { data: term, error: termError } = await db()
      .from("program_terms")
      .insert({ program_id: Number(program!.id), name: "TEST Term", start_date: "2098-09-06", end_date: "2098-11-22", weekly_fee_cents: 2500, term_fee_cents: 25000, active: true })
      .select("id")
      .single();
    expect(termError).toBeNull();
    const registration = await createFutprepPendingRegistration({ childName: `${MARK} child`, programSlug: slug, termId: Number(term!.id), enteredByStaff: MARK });

    const res = await POST(new Request("http://localhost/api/futprep/staff/payments", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ registrationId: registration.registrationId, amountCents: 3500, method: "cash", note: MARK }),
    }));
    expect(res.status).toBe(200);

    const { data: payments, error } = await db().from("payments").select("recorded_by").eq("registration_id", registration.registrationId);
    expect(error).toBeNull();
    expect(payments).toHaveLength(1);
    expect(payments![0].recorded_by).toBe("PortPass owner (TEST Founder)");
  });
});
