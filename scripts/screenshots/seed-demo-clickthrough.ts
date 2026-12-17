// Seeds the shareholder demo click-through (HQ for Bex, 16 Dec 2026) on the
// throwaway local Supabase stack that .github/workflows/demo-clickthrough.yml
// starts, after scripts/seed-test-data.ts. It never runs against a real
// project (assertLocalSupabase).
//
// Everything is invented, so the shots read well on a call: children as a
// first name and an initial, one coach, two made-up places. These are not
// real people, schools or fields. Contacts follow rule 4: @example.com
// addresses (never emailed, lib/email.ts) and 242-555-01xx numbers.
//
// The staff PIN comes from SCREENSHOT_PIN, generated for the run and masked.
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { assertLocalSupabase } from "../../lib/localStackOnly.mjs";

const BY = "demo seed";

function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}
function nassauToday(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Nassau" });
}
function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return iso(d);
}
function weekday(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 = Sunday
}
function must<T>(result: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (result.error || result.data === null || result.data === undefined) throw new Error(`Could not ${what}: ${result.error?.message ?? "no row"}`);
  return result.data as NonNullable<T>;
}

const CHILDREN = [
  // name, programme, payment
  ["Ava M.", "demo-little-kickers", "paid"], ["Leo B.", "demo-little-kickers", "paid"], ["Zara K.", "demo-little-kickers", "partial"],
  ["Eli R.", "demo-little-kickers", "pending"], ["Nia F.", "demo-little-kickers", "paid"], ["Kai D.", "demo-little-kickers", "pending"],
  ["Maya S.", "demo-juniors", "paid"], ["Noah W.", "demo-juniors", "paid"], ["Isla T.", "demo-juniors", "paid"],
  ["Omar P.", "demo-juniors", "partial"], ["Ruby C.", "demo-juniors", "pending"], ["Theo L.", "demo-juniors", "paid"],
  ["Jada H.", "demo-juniors", "paid"], ["Finn A.", "demo-eastside-juniors", "paid"], ["Lila G.", "demo-eastside-juniors", "pending"],
  ["Ezra N.", "demo-eastside-juniors", "paid"], ["Amara J.", "demo-eastside-juniors", "partial"], ["Jude V.", "demo-eastside-juniors", "paid"],
] as const;

async function main() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  const pin = process.env.SCREENSHOT_PIN;
  if (!url || !key || !pin) throw new Error("SUPABASE_URL, SUPABASE_SECRET_KEY and SCREENSHOT_PIN must be set.");
  assertLocalSupabase();
  const db = createClient(url, key);
  const today = nassauToday();

  const org = must(await db.from("organizations").select("id").eq("slug", "futprep").single(), "find Futprep");

  // Only the demo's own classes and places show: the integration-test
  // programmes and any older place on this throwaway stack are switched off.
  must(await db.from("programs").update({ active: false }).eq("organization_id", org.id).select("id"), "switch off the test programmes");
  must(await db.from("locations").update({ active: false }).eq("organization_id", org.id).select("id"), "switch off the test places");

  // Logins: an owner (CEO), the desk (admin) and a coach.
  const pinHash = createHash("sha256").update(pin).digest("hex");
  const staff = must(await db.from("staff_members").insert([
    { organization_id: org.id, account_key: "demo-ceo", name: "Sam K.", role: "ceo", pin_hash: pinHash, responsibilities: "", active: true },
    { organization_id: org.id, account_key: "demo-desk", name: "Nia P.", role: "admin", pin_hash: pinHash, responsibilities: "", active: true },
    { organization_id: org.id, account_key: "demo-coach", name: "Coach Jordan T.", role: "coach", pin_hash: pinHash, responsibilities: "", active: true },
  ]).select("id,account_key"), "add the demo logins");
  const coachLogin = staff.find((s) => s.account_key === "demo-coach")!.id;

  const places = must(await db.from("locations").insert([
    { organization_id: org.id, name: "Harbour Field", map_label: "West", address: "", active: true, cost_model: null, cost_cents: null, surface: "grass", private_sessions_ok: true, days_available: [1, 3, 5, 6], hours_note: null },
    { organization_id: org.id, name: "Eastside Park", map_label: "East", address: "", active: true, cost_model: null, cost_cents: null, surface: "grass", private_sessions_ok: true, days_available: [3], hours_note: null },
  ]).select("id,name"), "add the demo places");
  const harbour = places.find((p) => p.name === "Harbour Field")!.id;
  const eastside = places.find((p) => p.name === "Eastside Park")!.id;

  const coach = must(await db.from("coach_profiles").insert({
    organization_id: org.id, slug: "demo-coach-jordan", display_name: "Coach Jordan T.", nickname: "Coach Jordan", member_type: "coach",
    active: true, public_visible: true, bookable: true, working_days: [1, 3, 5], staff_member_id: coachLogin,
  }).select("id").single(), "add the demo coach");

  // Three classes with a term around today; the database trigger makes
  // each term's sessions.
  const termStart = addDays(today, -28);
  const termEnd = addDays(today, 56);
  const classes = [
    { slug: "demo-little-kickers", name: "Little Kickers", age_min: 3, age_max: 5, day_of_week: "Saturday", start_time: "9:00 AM", end_time: "9:45 AM", location: "Harbour Field", location_id: harbour },
    { slug: "demo-juniors", name: "Juniors", age_min: 6, age_max: 9, day_of_week: "Saturday", start_time: "10:00 AM", end_time: "11:00 AM", location: "Harbour Field", location_id: harbour },
    { slug: "demo-eastside-juniors", name: "Eastside Juniors", age_min: 6, age_max: 9, day_of_week: "Wednesday", start_time: "4:00 PM", end_time: "5:00 PM", location: "Eastside Park", location_id: eastside },
  ];
  const termOf = new Map<string, { programId: number; termId: number }>();
  for (const c of classes) {
    const program = must(await db.from("programs").insert({
      organization_id: org.id, ...c, program_type: "term", is_public: false, age_min_months: c.age_min * 12, age_max_months: c.age_max * 12 + 11,
      coed: true, capacity: 16, children_per_coach: 8, default_coaches: 2, active: true,
    }).select("id").single(), `add ${c.name}`);
    const term = must(await db.from("program_terms").insert({
      program_id: program.id, name: "Term 2", start_date: termStart, end_date: termEnd, weekly_fee_cents: 3400, term_fee_cents: 34000, active: true,
    }).select("id").single(), `add ${c.name}'s term`);
    termOf.set(c.slug, { programId: program.id, termId: term.id });
  }

  // Registrations, all invented, and what each has paid.
  const now = new Date().toISOString();
  const regs = CHILDREN.map(([child, slug, pay], i) => ({
    reference_code: `FP-DEMO-${String(i + 1).padStart(3, "0")}`,
    organization_id: org.id, program_id: termOf.get(slug)!.programId, term_id: termOf.get(slug)!.termId,
    parent_name: `Parent of ${child}`, parent_email: `demo-parent-${i + 1}@example.com`, parent_phone: `242-555-01${String(20 + i).padStart(2, "0")}`,
    relationship: "Parent", child_name: child, child_dob: slug === "demo-little-kickers" ? "2022-05-01" : "2018-05-01", gender: "Prefer not to say",
    emergency_contact_name: "Demo contact", emergency_contact_phone: "242-555-0199", allergies: "", medical_conditions: "", medications: "", special_needs: "",
    authorized_pickup: `Parent of ${child}`, additional_notes: "", photo_consent: "no", payment_frequency: "term",
    payment_method: i % 3 === 0 ? "bank_transfer" : "cash", amount_due_cents: 34000, registration_status: "confirmed",
    payment_status: pay, consent_version: "demo", consent_accepted: true, consent_at: now, signature_name: `Parent of ${child}`,
    submitted_at: now, is_new_family: false, commission_eligible: false, commission_reason: "demo seed",
  }));
  const inserted = must(await db.from("registrations").insert(regs).select("id,payment_status"), "add the demo registrations");
  const payments = inserted.filter((r) => r.payment_status !== "pending").map((r, i) => ({
    registration_id: r.id, amount_cents: r.payment_status === "paid" ? 34000 : 15000, method: i % 2 ? "bank_transfer" : "cash",
    status: "received", recorded_by: "Nia P.", note: "", reference: null, received_at: now, created_at: now,
  }));
  must(await db.from("payments").insert(payments).select("id"), "add the demo payments");

  // Private sessions at the prices parents see ($40 and $80).
  const { data: have } = await db.from("offerings").select("slug").eq("organization_id", org.id).in("slug", ["private-1on1", "private-60"]);
  const missing = [
    { slug: "private-1on1", name: "Private session · 30 min", duration_minutes: 30 },
    { slug: "private-60", name: "Private session · 60 min", duration_minutes: 60 },
  ].filter((row) => !(have ?? []).some((h) => h.slug === row.slug));
  if (missing.length) must(await db.from("offerings").insert(missing.map((row) => ({ ...row, price_cents: 0, summary: "One coach, one player.", organization_id: org.id, type: "service", price_unit: "per_session", min_children: 1, max_children: 1, is_published: true }))).select("id"), "add the private sessions");
  for (const [slug, cents] of [["private-1on1", 4000], ["private-60", 8000]] as const) {
    must(await db.from("offerings").update({ price_cents: cents, is_published: true }).eq("organization_id", org.id).eq("slug", slug).select("id"), "price the private sessions");
  }

  // Coach Jordan's open times: Mon, Wed and Fri for three weeks from
  // tomorrow, at 10:00 AM and 4:00 PM, at Harbour Field.
  const open: Array<Record<string, unknown>> = [];
  for (let d = 1; d <= 21; d++) {
    const date = addDays(today, d);
    if (![1, 3, 5].includes(weekday(date))) continue;
    for (const [start, end] of [["10:00 AM", "11:00 AM"], ["4:00 PM", "5:00 PM"]]) {
      open.push({ coach_id: coach.id, availability_date: date, start_time: start, end_time: end, status: "available", location: "Harbour Field", note: "", created_by: BY });
    }
  }
  must(await db.from("coach_availability").insert(open).select("id"), "add Coach Jordan's open times");

  // Three private sessions: one waiting for the desk, one booked for today
  // (on "This week"), and one last week not yet paid (on "Still to pay").
  const request = (n: number, child: string, status: string, date: string, time: string, minutes: number, place: number) => ({
    reference_code: `FP-S-DEMO${n}`, organization_id: org.id, preferred_coach_id: coach.id, assigned_coach_id: status === "pending" ? null : coach.id,
    request_type: "private_lesson", parent_name: `Parent of ${child}`, parent_email: `demo-private-${n}@example.com`, parent_phone: `242-555-01${70 + n}`,
    child_name: child, child_age: 8, requested_date: date, requested_start_time: time, duration_minutes: minutes, location_preference: "",
    location_id: place, session_goal: "First touch and passing", notes: "", status, time_to_confirm: false,
    price_cents: minutes === 60 ? 8000 : 4000, accepted_at: status === "pending" ? null : now,
  });
  must(await db.from("private_session_requests").insert([
    request(1, "Leo B.", "pending", addDays(today, 7), "4:00 PM", 60, harbour),
    request(2, "Maya S.", "accepted", today, "4:00 PM", 60, eastside),
    request(3, "Noah W.", "completed", addDays(today, -6), "10:00 AM", 30, harbour),
  ]).select("id"), "add the demo private sessions");

  console.log(`Seeded the demo click-through: ${inserted.length} registrations, ${open.length} open times, 3 private sessions.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
