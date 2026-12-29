import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { TEMPLATE_OWNER_NEW_REGISTRATION } from "@/db/registrationOwnerAlerts";
import { sendEmail } from "@/lib/email";
import { POST } from "./route";

// The owner's new-registration email (HQ for Bex, 28 Dec 2026) against
// CI's local Supabase stack: a claimed TEST business with an owner login
// gets exactly one email per registration, holding only the business, the
// class, place or waitlist, the reference and a link; an unclaimed one gets
// none. No email leaves: sendEmail is replaced, and every address is on the
// reserved test domain anyway. Every row is "TEST — delete" and removed.
vi.mock("@/lib/email", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/email")>()), sendEmail: vi.fn(async () => "sent" as const) }));

const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
const TAG = crypto.randomUUID().slice(0, 6);
const CLAIMED = `test-delete-owner-${TAG}`;
const UNCLAIMED = `test-delete-noowner-${TAG}`;
const CLASS = `test-delete-owner-class-${TAG}`;
const SMALL = `test-delete-owner-small-${TAG}`;
const OWNER_EMAIL = `test-delete-owner-${TAG}@test.portpass.local`;
const orgIds: number[] = [];
let claimedId = 0;
let unclaimedId = 0;
let ownerId = "";
let ip = 0;

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

function post(payload: Record<string, unknown>) {
  ip += 1;
  return POST(new Request("https://portpass.test/api/registrations", { method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": `10.19.0.${ip}` }, body: JSON.stringify(payload) }));
}

const CHILD = `Zephyrine TEST delete ${TAG}`;
const PARENT_EMAIL = `test-delete-parent-${TAG}@test.portpass.local`;
const DOB = day(-365 * 8);
const childPayload = (over: Record<string, unknown> = {}) => ({
  organizationSlug: CLAIMED,
  programSlug: CLASS,
  parentName: `TEST delete Parent ${TAG}`,
  parentEmail: PARENT_EMAIL,
  parentPhone: "242-555-0177",
  relationship: "Mother",
  childName: CHILD,
  childDob: DOB,
  gender: "Female",
  emergencyContactName: `ZZEMERGENCY${TAG}`,
  emergencyContactPhone: "242-555-0178",
  authorizedPickup: `ZZPICKUP${TAG}`,
  allergies: `ZZPEANUT${TAG}`,
  medicalConditions: `ZZASTHMA${TAG}`,
  medications: `ZZMEDS${TAG}`,
  paymentFrequency: "term",
  paymentMethod: "cash",
  photoConsent: "no",
  heardAboutUs: "instagram",
  consentAccepted: true,
  signatureName: `TEST delete Parent ${TAG}`,
  ...over,
});

const ownerCalls = () => vi.mocked(sendEmail).mock.calls.map((call) => call[0]).filter((sent) => sent.log?.template === TEMPLATE_OWNER_NEW_REGISTRATION);

beforeAll(async () => {
  const business = (name: string, slug: string) => ({ name, slug, primary_category: "education", status: "approved", one_liner: "TEST — delete.", brand_color: "#62078A", payment_methods: ["cash"] });
  const { data: orgs, error } = await db.from("organizations").insert([business(`TEST delete ${TAG} Tutoring`, CLAIMED), business(`TEST delete ${TAG} Unclaimed`, UNCLAIMED)]).select("id,slug");
  if (error || !orgs) throw new Error(`Could not seed the TEST businesses: ${error?.message}`);
  claimedId = Number(orgs.find((o) => o.slug === CLAIMED)!.id);
  unclaimedId = Number(orgs.find((o) => o.slug === UNCLAIMED)!.id);
  orgIds.push(claimedId, unclaimedId);
  // A page goes public only with a priced offering.
  for (const id of orgIds) {
    const offering = await db.from("offerings").insert({ organization_id: id, type: "service", slug: `test-${TAG}-${id}`, name: "TEST class", price_cents: 40000, is_published: true });
    if (offering.error) throw new Error(offering.error.message);
    const live = await db.from("organizations").update({ is_published: true, is_directory_listed: true, status: "live" }).eq("id", id);
    if (live.error) throw new Error(live.error.message);
  }
  for (const id of orgIds) {
    const settings = await db.from("organization_payment_settings").insert({ organization_id: id, reference_prefix: "TOA", accepted_methods: ["cash"] });
    if (settings.error) throw new Error(settings.error.message);
  }
  const created = await db.auth.admin.createUser({ email: OWNER_EMAIL, email_confirm: true });
  if (created.error || !created.data.user) throw new Error(`Could not seed the TEST owner: ${created.error?.message}`);
  ownerId = created.data.user.id;
  const member = await db.from("organization_members").insert({ organization_id: claimedId, user_id: ownerId, role: "org_owner" });
  if (member.error) throw new Error(member.error.message);

  const program = (organizationId: number, slug: string, capacity: number) => ({ organization_id: organizationId, slug, name: `TEST delete Biology ${slug.slice(-6)}`, program_type: "term", audience: "children", is_public: true, age_min: 4, age_max: 16, coed: true, location: "Online", day_of_week: "Friday", start_time: "5:00 PM", end_time: "7:00 PM", capacity, active: true });
  const { data: programs, error: programError } = await db.from("programs").insert([program(claimedId, CLASS, 10), program(claimedId, SMALL, 1), program(unclaimedId, `${CLASS}-u`, 10)]).select("id");
  if (programError || !programs) throw new Error(`Could not seed the TEST programmes: ${programError?.message}`);
  const terms = await db.from("program_terms").insert(programs.map((p) => ({ program_id: p.id, name: "TEST term", start_date: day(-7), end_date: day(49), weekly_fee_cents: 0, term_fee_cents: 160000, active: true })));
  if (terms.error) throw new Error(terms.error.message);
});

afterAll(async () => {
  for (const id of orgIds) {
    const { data: programs } = await db.from("programs").select("id").eq("organization_id", id);
    const ids = (programs ?? []).map((p) => p.id);
    if (ids.length) {
      await db.from("registrations").delete().in("program_id", ids);
      await db.from("sessions").delete().in("program_id", ids);
      await db.from("program_terms").delete().in("program_id", ids);
      await db.from("programs").delete().in("id", ids);
    }
    await db.from("message_log").delete().eq("organization_id", id);
    await db.from("organization_members").delete().eq("organization_id", id);
    await db.from("organization_payment_settings").delete().eq("organization_id", id);
    await db.from("offerings").delete().eq("organization_id", id);
    await db.from("audit_log").delete().eq("organization_id", id);
    await db.from("organizations").delete().eq("id", id);
  }
  if (ownerId) await db.auth.admin.deleteUser(ownerId);
});

describe("the owner hears about a registration through the business's own form", () => {
  it("sends the owner exactly one email, with only the business, class, place, reference and link", async () => {
    vi.mocked(sendEmail).mockClear();
    const response = await post(childPayload());
    expect(response.status).toBe(201);
    const { registration } = (await response.json()) as { registration: { referenceCode: string; registrationStatus: string } };
    expect(registration.registrationStatus).toBe("pending");
    await vi.waitFor(() => expect(ownerCalls()).toHaveLength(1), { timeout: 10_000 });
    // Give any second send a moment to show itself.
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(ownerCalls()).toHaveLength(1);
    const [sent] = ownerCalls();
    const saved = (await db.from("registrations").select("id").eq("reference_code", registration.referenceCode).single()).data!;
    expect(sent.to).toBe(OWNER_EMAIL);
    for (const text of [`TEST delete ${TAG} Tutoring`, `TEST delete Biology ${CLASS.slice(-6)}`, registration.referenceCode, "A place, waiting for you to confirm", `https://portpass.test/business/${CLAIMED}/registrations/${saved.id}`]) expect(sent.html).toContain(text);
    const everything = `${sent.subject}\n${sent.html}`;
    for (const never of [CHILD, "Zephyrine", DOB, PARENT_EMAIL, `TEST delete Parent ${TAG}`, "242-555-0177", "2425550177", "242-555-0178", "ZZEMERGENCY", "ZZPICKUP", "ZZPEANUT", "ZZASTHMA", "ZZMEDS"]) expect(everything).not.toContain(never);
    // The parent's own email still goes, to the parent.
    expect(vi.mocked(sendEmail).mock.calls.some((call) => call[0].to === PARENT_EMAIL)).toBe(true);
  });

  it("tells the owner about a waitlist entry as the waitlist", async () => {
    expect((await post(childPayload({ programSlug: SMALL, childName: `TEST delete First ${TAG}` }))).status).toBe(201);
    await vi.waitFor(() => expect(ownerCalls().length).toBeGreaterThan(0), { timeout: 10_000 });
    vi.mocked(sendEmail).mockClear();
    const response = await post(childPayload({ programSlug: SMALL, childName: `TEST delete Second ${TAG}`, mode: "waitlist" }));
    expect(response.status).toBe(201);
    expect(((await response.json()) as { registration: { registrationStatus: string } }).registration.registrationStatus).toBe("waitlist");
    await vi.waitFor(() => expect(ownerCalls()).toHaveLength(1), { timeout: 10_000 });
    expect(ownerCalls()[0].subject).toContain("new waitlist place");
  });

  it("sends nothing for a business nobody has claimed, and the registration still goes through", async () => {
    vi.mocked(sendEmail).mockClear();
    const response = await post(childPayload({ organizationSlug: UNCLAIMED, programSlug: `${CLASS}-u`, childName: `TEST delete Third ${TAG}` }));
    expect(response.status).toBe(201);
    await vi.waitFor(async () => {
      const { data } = await db.from("message_log").select("recipient,status").eq("organization_id", unclaimedId).eq("template", TEMPLATE_OWNER_NEW_REGISTRATION);
      expect(data).toEqual([{ recipient: "(no owner on file)", status: "skipped" }]);
    }, { timeout: 10_000 });
    expect(ownerCalls()).toHaveLength(0);
  });

  it("still registers when the owner's email fails", async () => {
    vi.mocked(sendEmail).mockImplementation(async (input) => {
      if (input.log?.template === TEMPLATE_OWNER_NEW_REGISTRATION) throw new Error("Resend down");
      return "sent";
    });
    const response = await post(childPayload({ childName: `TEST delete Fourth ${TAG}` }));
    expect(response.status).toBe(201);
    await vi.waitFor(() => expect(ownerCalls()).toHaveLength(1), { timeout: 10_000 });
    vi.mocked(sendEmail).mockReset().mockResolvedValue("sent");
  });
});
