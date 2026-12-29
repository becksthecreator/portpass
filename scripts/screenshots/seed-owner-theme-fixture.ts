// The owner-screens look (Bex, 28 Dec 2026): a TEST business on the
// classes layout in Tyra's colours, its TEST owner, one class with a term,
// and a few invented registrations, on the throwaway local Supabase stack
// only. No health, allergy, medication or emergency detail is filled in,
// and the owner can't see medical details anyway. Every address is on a
// reserved domain and every phone is 242-555-01xx. Writes the fixture to
// SCREENSHOT_FIXTURE for capture-owner-theme.mjs.
import { writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { assertLocalSupabase } from "../../lib/localStackOnly.mjs";

const SLUG = "test-owner-theme";
const OWNER_EMAIL = "test-owner-theme@test.portpass.local";
// A TEST stand-in mark, not anyone's real logo.
const LOGO = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='12' fill='%2362078A'/%3E%3Ctext x='32' y='43' font-family='Arial' font-weight='700' font-size='28' fill='%23F7A3A0' text-anchor='middle'%3ETT%3C/text%3E%3C/svg%3E";
const CHILDREN = ["Aria TEST", "Bodhi TEST", "Cleo TEST", "Dax TEST"];

function must<T>(result: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (result.error || result.data === null || result.data === undefined) throw new Error(`Could not ${what}: ${result.error?.message ?? "no row"}`);
  return result.data as NonNullable<T>;
}

async function main() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  const out = process.env.SCREENSHOT_FIXTURE;
  if (!url || !key || !out) throw new Error("SUPABASE_URL, SUPABASE_SECRET_KEY and SCREENSHOT_FIXTURE must be set.");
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

  writeFileSync(out, JSON.stringify({ slug: SLUG, organizationId: org.id, ownerEmail: OWNER_EMAIL }));
  console.log("Seeded the owner-theme TEST business.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
