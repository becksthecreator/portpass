// Seeds and tidies the TEST data for the Futprep shareholder pack
// (.github/workflows/futprep-pack-screenshots.yml). Runs only against the
// throwaway local Supabase stack that job starts, after
// scripts/seed-test-data.ts and scripts/screenshots/seed-staff-fixture.ts,
// whose class, children, coach and CEO logins, class updates and growth
// numbers it reuses. Never against a real project, and those two shared
// seeds are left as they are: everything here happens after them.
//
// What it does, on the local stack only:
// - gives the rows a shot can show neutral demo labels ("Player A Demo",
//   "Parent A Demo", "Coach Demo", "Lyford field (demo)", "FP-DEMO-0001"),
//   still plainly not real people: @example.com emails, 242-555-01xx phones;
// - makes the staff fixture's class Futprep Kickers with a short Term 1
//   running now, and the base seed's Lil Kickers the same Term 1, so the
//   growth report reads one honest term (it reports the term running today;
//   Term 2 starts in January, so it shows as "Next term: sign-ups so far");
// - opens Term 2 on both classes (the dates in app/futprep/config.ts, the
//   prices below), so /futprep/register shows the Term 2 classes;
// - adds demo bank details on the local Futprep (never Futprep's real account);
// - logs coaching hours and session plans on the Saturdays already played;
// - adds a demo parent with a child confirmed in Kickers, for /account
//   "Coming up" and the parents' class updates.
// No child has health notes (rule 3).
//
// Adds the parent's email to $SCREENSHOT_FIXTURE (JSON) for the capture script.
import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { assertLocalSupabase } from "../../lib/localStackOnly.mjs";
import { FUTPREP_TERM } from "../../app/futprep/config";
import { assertPackLocalOnly } from "../../lib/packLocalOnly.mjs";

// Before anything else: the local stack or nothing (Security on #309). It
// checks the address, the hosted-project and Vercel variables and the keys,
// and names the failed check without printing a URL or a key.
assertPackLocalOnly();

// Term prices, in cents. Production's Term 2 prices (checked 29 Nov 2026):
// Lil Kickers $340 a term or $34 a week, Kickers $420 a term or $42 a week.
const LIL_KICKERS_TERM_FEE_CENTS = 34000;
const LIL_KICKERS_WEEKLY_FEE_CENTS = 3400;
const KICKERS_TERM_FEE_CENTS = 42000;
const KICKERS_WEEKLY_FEE_CENTS = 4200;

const PLACE = "Lyford field (demo)";
const letter = (i: number) => String.fromCharCode(65 + i);
const parentEmail = (i: number) => `demo-parent-${letter(i).toLowerCase()}@example.com`;
const phone = (n: number) => `+124255501${String(n).padStart(2, "0")}`; // 242-555-01xx (rule 4)

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function check(error: { message: string } | null, what: string) {
  if (error) throw new Error(`Could not ${what}: ${error.message}`);
}

async function main() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  const out = process.env.SCREENSHOT_FIXTURE;
  if (!url || !key || !out) throw new Error("SUPABASE_URL, SUPABASE_SECRET_KEY and SCREENSHOT_FIXTURE must be set.");
  assertLocalSupabase();
  const db = createClient(url, key);
  const fixture = JSON.parse(readFileSync(out, "utf8")) as { programId: number; termId: number; sessionDate: string };
  if (!fixture.programId || !fixture.termId || !fixture.sessionDate) throw new Error("Run seed-staff-fixture.ts first: its class is missing from the fixture file.");

  const { data: org, error: orgError } = await db.from("organizations").select("id").eq("slug", "futprep").single();
  if (orgError || !org) throw new Error(`Futprep organization missing: ${orgError?.message}`);

  // The base seed's two test-only classes are not Futprep classes: removed
  // (they have no registrations), or, if anything holds on to them, made a
  // school contract, which no Futprep screen in the pack lists.
  const { data: extras } = await db.from("programs").select("id").eq("organization_id", org.id).in("slug", ["full-test-program", "inactive-test-program"]);
  for (const extra of extras ?? []) {
    const { error } = await db.from("programs").delete().eq("id", extra.id);
    if (error) check((await db.from("programs").update({ program_type: "contract", active: false, is_public: false }).eq("id", extra.id)).error, "hide a test-only class");
  }

  // The place.
  check((await db.from("locations").update({ name: PLACE, map_label: "Lyford Cay", address: "Lyford Cay, New Providence (demo)", hours_note: "Saturday mornings" }).eq("organization_id", org.id).like("name", "TEST%field")).error, "rename the field");
  check((await db.from("locations").update({ name: "Demo hall", map_label: "Nassau", address: "Nassau (demo)" }).eq("organization_id", org.id).like("name", "TEST%gym")).error, "rename the hall");

  // Term 1, running now: from the staff fixture's start to the Saturday
  // after next. Sessions after it are removed.
  const { data: demoTerm, error: demoTermError } = await db.from("program_terms").select("start_date").eq("id", fixture.termId).single();
  if (demoTermError || !demoTerm) throw new Error(`Could not read the fixture's term: ${demoTermError?.message}`);
  const term1Start = String(demoTerm.start_date);
  const term1End = addDays(fixture.sessionDate, 7);

  // Futprep Kickers: the staff fixture's class (ages 3–6), listed, with two
  // coaches on duty by default so twelve children are within the ratio.
  check((await db.from("programs").update({ slug: "kickers", name: "Futprep Kickers", is_public: true, location: PLACE, default_coaches: 2 }).eq("id", fixture.programId)).error, "rename the class");
  // Term 1 is under way, so it no longer takes registrations: the form shows Term 2 only.
  const closed = new Date(Date.now() - 3600_000).toISOString();
  check((await db.from("program_terms").update({ name: "Term 1", end_date: term1End, weekly_fee_cents: KICKERS_WEEKLY_FEE_CENTS, term_fee_cents: KICKERS_TERM_FEE_CENTS, registration_closes_at: closed }).eq("id", fixture.termId)).error, "set Kickers' Term 1");
  check((await db.from("sessions").delete().eq("term_id", fixture.termId).gt("session_date", term1End)).error, "trim Kickers' Term 1");

  // Lil Kickers: the base seed's class, the same Term 1 (closed for
  // registration), its own times and production's ages (1½–3, as
  // app/futprep/config.ts has them).
  const { data: lil, error: lilError } = await db.from("programs").select("id").eq("organization_id", org.id).eq("slug", "lil-kickers").single();
  if (lilError || !lil) throw new Error(`Could not find Lil Kickers: ${lilError?.message}`);
  check((await db.from("programs").update({ location: PLACE, start_time: "9:00 AM", end_time: "9:30 AM", age_min: 1, age_max: 3, age_min_months: 18, age_max_months: 47 }).eq("id", lil.id)).error, "tidy Lil Kickers");
  const { data: lilTerm1, error: lilTermError } = await db.from("program_terms").select("id").eq("program_id", lil.id).eq("name", "Term 1").single();
  if (lilTermError || !lilTerm1) throw new Error(`Could not find Lil Kickers' Term 1: ${lilTermError?.message}`);
  check((await db.from("program_terms").update({ start_date: term1Start, end_date: term1End, weekly_fee_cents: LIL_KICKERS_WEEKLY_FEE_CENTS, term_fee_cents: LIL_KICKERS_TERM_FEE_CENTS, registration_closes_at: closed }).eq("id", lilTerm1.id)).error, "set Lil Kickers' Term 1");
  check((await db.from("sessions").delete().eq("term_id", lilTerm1.id).or(`session_date.lt.${term1Start},session_date.gt.${term1End}`)).error, "trim Lil Kickers' Term 1");

  // Term 2, open for registration since yesterday.
  const opened = new Date(Date.now() - 86_400_000).toISOString();
  const term2 = (programId: number, weekly: number, term: number) => ({
    program_id: programId, name: FUTPREP_TERM.name, start_date: FUTPREP_TERM.startDate, end_date: FUTPREP_TERM.endDate, break_dates: [],
    weekly_fee_cents: weekly, term_fee_cents: term, registration_fee_cents: 0, registration_opens_at: opened, active: true,
  });
  check((await db.from("program_terms").insert([
    term2(Number(lil.id), LIL_KICKERS_WEEKLY_FEE_CENTS, LIL_KICKERS_TERM_FEE_CENTS),
    term2(fixture.programId, KICKERS_WEEKLY_FEE_CENTS, KICKERS_TERM_FEE_CENTS),
  ])).error, "open Term 2");
  check((await db.from("sessions").update({ location: PLACE }).in("program_id", [lil.id, fixture.programId])).error, "rename Term 2's place");

  // Staff and coaches.
  const staffNames: Record<string, string> = { "test-ceo": "Head Coach Demo", "test-coach": "Coach Demo", "test-desk": "Desk Demo" };
  for (const [account, name] of Object.entries(staffNames)) check((await db.from("staff_members").update({ name }).eq("account_key", account)).error, "rename a staff login");
  check((await db.from("staff_members").update({ name: "Assistant Coach Demo" }).like("name", "TEST%Coach Zed")).error, "rename the assistant");
  check((await db.from("coach_profiles").update({ display_name: "Coach Demo", nickname: "Coach Demo" }).eq("slug", "test-delete-coach-bex")).error, "rename the coach");
  check((await db.from("coach_profiles").update({ display_name: "Assistant Coach Demo", nickname: null }).eq("slug", "test-delete-coach-dre")).error, "rename the assistant coach");
  check((await db.from("people").update({ name: "Owner Demo" }).like("name", "TEST%Owner")).error, "rename the owner");

  // Children and parents, in reference order: Player Demo A, Parent Demo A…
  const { data: regs, error: regsError } = await db.from("registrations").select("id,reference_code").eq("organization_id", org.id).order("reference_code");
  if (regsError || !regs) throw new Error(`Could not read the registrations: ${regsError?.message}`);
  for (const [i, reg] of regs.entries()) {
    const parent = `Parent ${letter(i)} Demo`;
    check((await db.from("registrations").update({
      reference_code: `FP-DEMO-${String(i + 1).padStart(4, "0")}`,
      child_name: `Player ${letter(i)} Demo`, parent_name: parent, parent_email: parentEmail(i), parent_phone: phone(i),
      authorized_pickup: parent, signature_name: parent, emergency_contact_name: "Emergency Contact Demo", emergency_contact_phone: phone(99),
    }).eq("id", reg.id)).error, "rename a registration");
  }
  check((await db.from("private_session_requests").update({ parent_name: "Parent Demo", child_name: "Player Demo" }).eq("organization_id", org.id)).error, "rename the private sessions");

  // Class updates: the coach's name and neutral wording.
  const { data: posts } = await db.from("class_posts").select("id").eq("organization_id", org.id).order("created_at");
  const bodies = [
    "Welcome to the term!\n\nBring water and shin pads. We start at 10:00 on the field by the gate.",
    "Great effort on Saturday, everyone. This week we work on dribbling with both feet.",
  ];
  for (const [i, post] of (posts ?? []).entries()) check((await db.from("class_posts").update({ author_name: "Coach Demo", body: bodies[i] ?? bodies[1] }).eq("id", post.id)).error, "reword a class update");

  // Coaching hours and plans on the Saturdays already played (the CEO
  // overview adds up staff_work_logs), and a plan for the next one.
  const { data: kickersSessions } = await db.from("sessions").select("id,session_date").eq("term_id", fixture.termId).lte("session_date", fixture.sessionDate).order("session_date");
  const played = (kickersSessions ?? []).filter((s) => String(s.session_date) < fixture.sessionDate);
  const logs = played.flatMap((s) => ["Coach Demo", "Assistant Coach Demo"].map((staff_name) => ({ session_id: s.id, staff_name, work_date: s.session_date, start_time: "9:30 AM", end_time: "11:00 AM", hours: 1.5, notes: "Set-up, session and pack-down." })));
  if (logs.length) check((await db.from("staff_work_logs").insert(logs)).error, "log coaching hours");
  const { data: term1Sessions } = await db.from("sessions").select("id").in("term_id", [fixture.termId, lilTerm1.id]).lte("session_date", fixture.sessionDate);
  const plans = (term1Sessions ?? []).map((s) => ({ session_id: s.id, title: "Passing and first touch", plan_text: "Warm-up, passing pairs, small-sided games, cool-down.", parent_note: "Bring water and shin pads, and arrive ten minutes early.", updated_by: "Coach Demo" }));
  if (plans.length) check((await db.from("session_plans").upsert(plans, { onConflict: "session_id" })).error, "add session plans");

  // How to pay: demo bank details on the local Futprep.
  check((await db.from("organization_payment_settings").upsert(
    { organization_id: org.id, reference_prefix: "FP", accepted_methods: ["bank_transfer", "cash"], bank_name: "Demo Bank", account_name: "Futprep Athletics (demo)", account_number_last4: "0000", transfer_instructions: "Put your reference in the transfer note.", cash_note: "Pay a coach at the field." },
    { onConflict: "organization_id" },
  )).error, "add the demo payment details");

  // The demo parent with a sign-in, and their child confirmed in Kickers'
  // Term 1, payment still due. No health notes (rule 3).
  const n = regs.length;
  const email = parentEmail(n);
  const parent = `Parent ${letter(n)} Demo`;
  const { data: created, error: createError } = await db.auth.admin.createUser({ email, email_confirm: true });
  if (createError || !created.user) throw new Error(`Could not add the demo parent's sign-in: ${createError?.message}`);
  // Their name on the account, so /account greets them rather than asking.
  check((await db.from("profiles").update({ full_name: parent, name_from_email: false }).eq("user_id", created.user.id)).error, "name the demo parent");
  const now = new Date().toISOString();
  check((await db.from("registrations").insert({
    reference_code: "FP-DEMO-0101", organization_id: org.id, program_id: fixture.programId, term_id: fixture.termId,
    parent_name: parent, parent_email: email, parent_phone: phone(30), relationship: "Parent",
    child_name: `Player ${letter(n)} Demo`, child_dob: "2021-06-01", gender: "Prefer not to say",
    emergency_contact_name: "Emergency Contact Demo", emergency_contact_phone: phone(99),
    allergies: "", medical_conditions: "", medications: "", special_needs: "",
    authorized_pickup: parent, additional_notes: "", photo_consent: "no",
    payment_frequency: "term", payment_method: "bank_transfer", amount_due_cents: KICKERS_TERM_FEE_CENTS,
    registration_status: "confirmed", payment_status: "pending",
    consent_version: "test", consent_accepted: true, consent_at: now, signature_name: parent, submitted_at: now,
    is_new_family: true, commission_eligible: false, commission_reason: "Demo fixture",
  })).error, "add the demo parent's registration");

  writeFileSync(out, JSON.stringify({ ...fixture, packParentEmail: email, packParentName: parent, nextLetter: n + 1 }, null, 2));
  console.log(`Seeded the Futprep shareholder pack (local stack): Term 1 to ${term1End}, Term 2 open, ${logs.length} coaching logs, one demo parent.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
