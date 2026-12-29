// The owner-screens look (Bex, 28 Dec 2026): a TEST business on the
// classes layout in Tyra's colours, its TEST owner, one class with a term,
// and a few invented registrations, on the throwaway local Supabase stack
// only. No health, allergy, medication or emergency detail is filled in,
// and the owner can't see medical details anyway. Every address is on a
// reserved domain and every phone is 242-555-01xx. Writes the fixture to
// SCREENSHOT_FIXTURE for capture-owner-theme.mjs.
//
// Also, for Futprep's look: a TEST owner login on Futprep (org 1 on the
// throwaway stack), a TEST CEO staff login with the one-run
// SCREENSHOT_PIN, and one outstanding TEST payment request on each business,
// so the payments screens show a request and its void (danger) button.
import { createHash, randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { assertLocalSupabase } from "../../lib/localStackOnly.mjs";

const SLUG = "test-owner-theme";
const OWNER_EMAIL = "test-owner-theme@test.portpass.local";
// A TEST stand-in mark, not anyone's real logo.
const LOGO = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='12' fill='%2362078A'/%3E%3Ctext x='32' y='43' font-family='Arial' font-weight='700' font-size='28' fill='%23F7A3A0' text-anchor='middle'%3ETT%3C/text%3E%3C/svg%3E";
const CHILDREN = ["Aria TEST", "Bodhi TEST", "Cleo TEST", "Dax TEST"];
// Staff logins sit on organisation 1 (app/futprep/staff-auth.ts still says so);
// the owner screens and payments find Futprep by its slug, which on this stack
// is a different organisation, so the owner and the request go there.
const STAFF_ORG_ID = 1;
const FUTPREP_OWNER_EMAIL = "test-futprep-look-owner@test.portpass.local";
const FUTPREP_STAFF = [
  { account_key: "test-look-ceo", name: "TEST Look CEO", role: "ceo" },
  // A coach without the medical view: the coach screens are shot, and no
  // child's health or emergency detail may show in them.
  { account_key: "test-look-coach", name: "TEST Look Coach", role: "coach", can_view_medical: false },
];
const nassauDay = (offsetDays: number) => new Date(Date.now() + offsetDays * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Nassau" });

function must<T>(result: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (result.error || result.data === null || result.data === undefined) throw new Error(`Could not ${what}: ${result.error?.message ?? "no row"}`);
  return result.data as NonNullable<T>;
}

async function main() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  const out = process.env.SCREENSHOT_FIXTURE;
  const pin = process.env.SCREENSHOT_PIN;
  if (!url || !key || !out || !pin) throw new Error("SUPABASE_URL, SUPABASE_SECRET_KEY, SCREENSHOT_FIXTURE and SCREENSHOT_PIN must be set.");
  assertLocalSupabase();
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const org = must(await db.from("organizations").insert({
    name: "TEST Tutoring Studio", slug: SLUG, primary_category: "education", subcategory: "tutoring", status: "approved",
    one_liner: "TEST — delete. Biology classes online, Fridays 5–7 pm.", brand_color: "#62078A", logo_url: LOGO, payment_methods: ["cash", "bank_transfer"],
    identity_layout: "classes",
    theme: { background: "#3D0B5C", accent: "#F7A3A0", accentDark: "#B03A48", paper: "#FAF4EE", headline: "BGCSE Biology *Mastery*" },
  }).select("id").single(), "add the TEST business");

  const created = await db.auth.admin.createUser({ email: OWNER_EMAIL, email_confirm: true, user_metadata: { full_name: "TEST Owner" } });
  if (created.error || !created.data.user) throw new Error(`Could not add the TEST owner: ${created.error?.message}`);
  must(await db.from("organization_members").insert({ organization_id: org.id, user_id: created.data.user.id, role: "org_owner", can_view_medical: false }).select("id"), "make the TEST owner an owner");

  must(await db.from("organization_payment_settings").insert({ organization_id: org.id, reference_prefix: "TTS", accepted_methods: ["cash", "bank_transfer"], bank_name: "TEST Bank", account_name: "TEST Tutoring Studio", account_number_last4: "0042" }).select("organization_id"), "add the payment settings");
  must(await db.from("offerings").insert({ organization_id: org.id, type: "service", slug: "test-biology", name: "TEST Biology Mastery", price_cents: 40000, price_unit: "per_month", is_published: true, inclusions: ["Small groups", "Monthly mock exams"] }).select("id"), "add the offering");

  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const program = must(await db.from("programs").insert({
    organization_id: org.id, slug: "test-biology", name: "TEST Biology Mastery", program_type: "term", audience: "children", is_public: true,
    age_min: 0, age_max: 99, coed: true, location: "Online", day_of_week: "Friday", start_time: "5:00 PM", end_time: "7:00 PM", capacity: 10, active: true,
  }).select("id").single(), "add the class");
  const term = must(await db.from("program_terms").insert({ program_id: program.id, name: "TEST term", start_date: day(14), end_date: day(110), weekly_fee_cents: 0, term_fee_cents: 160000, active: true }).select("id").single(), "add the term");

  const now = new Date().toISOString();
  must(await db.from("registrations").insert(CHILDREN.map((child, i) => ({
    reference_code: `PP-TEST-OWN${i + 1}`,
    organization_id: org.id, program_id: program.id, term_id: term.id,
    parent_name: `TEST Parent ${i + 1}`, parent_email: `test-owner-theme-parent-${i + 1}@test.portpass.local`, parent_phone: `242-555-01${String(30 + i)}`,
    relationship: "Parent", child_name: child, child_dob: "2010-05-01", gender: "Prefer not to say",
    emergency_contact_name: "", emergency_contact_phone: "", allergies: "", medical_conditions: "", medications: "", special_needs: "",
    authorized_pickup: null, additional_notes: "", photo_consent: "no", payment_frequency: "term",
    payment_method: i % 2 ? "bank_transfer" : "cash", amount_due_cents: 160000, registration_status: i === 3 ? "waitlist" : i === 0 ? "confirmed" : "pending",
    payment_status: "pending", consent_version: "test", consent_accepted: true, consent_at: now, signature_name: `TEST Parent ${i + 1}`,
    submitted_at: now, is_new_family: true, commission_eligible: false, commission_reason: "TEST seed",
  }))).select("id"), "add the TEST registrations");

  // One outstanding TEST payment request on a business, by its TEST owner.
  const outstandingRequest = async (organizationId: number, createdBy: string, prefix: string, n: number) => {
    const request = must(await db.rpc("payment_request_create", {
      p: {
        organization_id: organizationId, default_prefix: prefix, public_token: randomBytes(20).toString("hex"),
        customer_name: `TEST Parent ${n}`, customer_phone: `+124255501${60 + n}`, customer_email: `test-look-parent-${n}@test.portpass.local`,
        line_items: [{ label: "TEST term fee", qty: 1, unit_cents: 40000 }], total_cents: 40000, due_date: nassauDay(7),
        allow_part_payment: false, methods_allowed: ["bank_transfer", "cash"], created_by: createdBy, created_by_name: "TEST Owner",
      },
    }), "add a TEST payment request");
    return Number((request as { id: number }).id);
  };
  const requestId = await outstandingRequest(org.id, created.data.user.id, "TTS", 1);

  // Futprep: a TEST owner, a TEST CEO staff login and one TEST request.
  const futprepOrg = must(await db.from("organizations").select("id").eq("slug", "futprep").single(), "find Futprep");
  // Its mark, as live Futprep has it (logo_url /futprep-logo.png, in public/),
  // so the owner home shows its logo on the white tile.
  must(await db.from("organizations").update({ logo_url: "/futprep-logo.png" }).eq("id", futprepOrg.id).select("id"), "give TEST Futprep its mark");
  const futprepOwner = await db.auth.admin.createUser({ email: FUTPREP_OWNER_EMAIL, email_confirm: true, user_metadata: { full_name: "TEST Futprep Owner" } });
  if (futprepOwner.error || !futprepOwner.data.user) throw new Error(`Could not add the TEST Futprep owner: ${futprepOwner.error?.message}`);
  must(await db.from("organization_members").insert({ organization_id: futprepOrg.id, user_id: futprepOwner.data.user.id, role: "org_owner", can_view_medical: false }).select("id"), "make the TEST Futprep owner an owner");
  const pinHash = createHash("sha256").update(pin).digest("hex");
  for (const account of FUTPREP_STAFF) {
    must(await db.from("staff_members").insert({ organization_id: STAFF_ORG_ID, ...account, pin_hash: pinHash, responsibilities: "", active: true }).select("id"), `add the TEST staff login ${account.account_key}`);
  }
  const futprepRequestId = await outstandingRequest(futprepOrg.id, futprepOwner.data.user.id, "FP", 2);
  // A TEST staff invite, so the join screen shows its form. Its token is for
  // this run's throwaway stack only and goes no further than the fixture.
  const inviteToken = randomBytes(18).toString("base64url");
  must(await db.from("staff_invites").insert({
    organization_id: STAFF_ORG_ID, name: "TEST Look Invitee", role: "coach",
    token_hash: createHash("sha256").update(inviteToken).digest("hex"),
    expires_at: new Date(Date.now() + 24 * 3_600_000).toISOString(),
  }).select("id"), "add the TEST staff invite");

  writeFileSync(out, JSON.stringify({
    slug: SLUG, organizationId: org.id, ownerEmail: OWNER_EMAIL, requestId,
    futprep: { slug: "futprep", ownerEmail: FUTPREP_OWNER_EMAIL, ceo: FUTPREP_STAFF[0].account_key, coach: FUTPREP_STAFF[1].account_key, requestId: futprepRequestId, inviteToken },
  }));
  console.log("Seeded the owner-theme TEST business.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
