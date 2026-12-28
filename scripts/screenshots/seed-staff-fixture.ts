// Seeds TEST data for the staff screenshot job (.github/workflows/
// staff-screenshots.yml). Runs only against the throwaway local Supabase
// stack that job starts, after scripts/seed-test-data.ts -- never against
// a real project. Every name is "TEST — delete".
//
// The staff PIN comes from the SCREENSHOT_PIN environment variable, which
// the workflow generates at random for this one run and masks in the logs.
// Only a hash is stored, deliberately in the OLD unsalted SHA-256 form:
// the job's first sign-in then exercises the upgrade to the salted scrypt
// form that app/futprep/staff-auth.ts does for a real account (Brief 24 D).
//
// Writes the ids the capture script needs to $SCREENSHOT_FIXTURE (JSON).
import { createHash, randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { assertLocalSupabase } from "../../lib/localStackOnly.mjs";

const MARK = "TEST — delete";

function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function saturdayOnOrAfter(date: Date): Date {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 12));
  while (d.getUTCDay() !== 6) d.setUTCDate(d.getUTCDate() + 1);
  return d;
}

async function main() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  const pin = process.env.SCREENSHOT_PIN;
  const out = process.env.SCREENSHOT_FIXTURE;
  if (!url || !key || !pin || !out) throw new Error("SUPABASE_URL, SUPABASE_SECRET_KEY, SCREENSHOT_PIN and SCREENSHOT_FIXTURE must be set.");
  assertLocalSupabase();
  const db = createClient(url, key);

  const { data: org, error: orgError } = await db.from("organizations").select("id").eq("slug", "futprep").single();
  if (orgError || !org) throw new Error(`Futprep organization missing: ${orgError?.message}`);

  // Staff accounts: a CEO (sees everything) and a coach.
  const pinHash = createHash("sha256").update(pin).digest("hex");
  const accounts = [
    { account_key: "test-ceo", name: `${MARK} Coach Alex`, role: "ceo" },
    { account_key: "test-coach", name: `${MARK} Coach Bex`, role: "coach" },
    // Brief 31 (A): the registration desk without the medical switch.
    { account_key: "test-desk", name: `${MARK} Desk`, role: "admin" },
  ];
  for (const account of accounts) {
    // app/futprep/staff-auth.ts still reads staff accounts from organization
    // id 1 (FUTPREP_ORG_ID), whichever organisation that is locally.
    const { error } = await db.from("staff_members").insert({ organization_id: 1, ...account, pin_hash: pinHash, responsibilities: "", active: true });
    if (error) throw new Error(`Could not seed staff account: ${error.message}`);
  }

  // A Saturday class with a term around today: 20 places, 8 children per
  // coach, one coach by default (so a cap of 8).
  const nextSaturday = saturdayOnOrAfter(new Date());
  const start = new Date(nextSaturday);
  start.setUTCDate(start.getUTCDate() - 21);
  const end = new Date(nextSaturday);
  end.setUTCDate(end.getUTCDate() + 63);

  const { data: program, error: programError } = await db
    .from("programs")
    .insert({
      organization_id: org.id, slug: "test-delete-kickers", name: `${MARK} Kickers`, program_type: "term", is_public: false,
      age_min: 3, age_max: 6, age_min_months: 36, age_max_months: 83, coed: true, location: "TEST field",
      day_of_week: "Saturday", start_time: "10:00 AM", end_time: "10:45 AM", capacity: 20, children_per_coach: 8, default_coaches: 1, active: true,
    })
    .select("id")
    .single();
  if (programError || !program) throw new Error(`Could not seed program: ${programError?.message}`);

  const { data: term, error: termError } = await db
    .from("program_terms")
    .insert({ program_id: program.id, name: "TEST Term", start_date: iso(start), end_date: iso(end), weekly_fee_cents: 4500, term_fee_cents: 42000, active: true })
    .select("id")
    .single();
  if (termError || !term) throw new Error(`Could not seed term: ${termError?.message}`);

  const { data: session, error: sessionError } = await db
    .from("sessions")
    .select("id,session_date")
    .eq("term_id", term.id)
    .eq("session_date", iso(nextSaturday))
    .single();
  if (sessionError || !session) throw new Error(`The trigger did not create the session: ${sessionError?.message}`);

  // Eleven TEST children: more than one coach allows.
  const now = new Date().toISOString();
  const rows = Array.from({ length: 11 }, (_, i) => ({
    reference_code: `FP-TEST-${String(i + 1).padStart(4, "0")}`,
    organization_id: org.id,
    program_id: program.id,
    term_id: term.id,
    parent_name: `${MARK} Parent ${i + 1}`,
    parent_email: `test-delete-parent-${i + 1}@test.portpass.local`,
    parent_phone: `+12425550${100 + i}`, // 242-555-0100 to 0110 (rule 4)
    relationship: "Parent",
    child_name: `${MARK} Child ${String.fromCharCode(65 + i)}`,
    child_dob: "2022-03-01",
    gender: "Prefer not to say",
    emergency_contact_name: `${MARK} Emergency`,
    emergency_contact_phone: "+12425550199",
    allergies: "",
    medical_conditions: "",
    medications: "",
    special_needs: "",
    authorized_pickup: `${MARK} Parent ${i + 1}`,
    additional_notes: "",
    photo_consent: "no",
    payment_frequency: "term",
    payment_method: "cash",
    amount_due_cents: 42000,
    registration_status: i < 8 ? "confirmed" : "pending",
    payment_status: i < 5 ? "paid" : "pending",
    consent_version: "test",
    consent_accepted: true,
    consent_at: now,
    signature_name: `${MARK} Parent ${i + 1}`,
    submitted_at: now,
    is_new_family: false,
    commission_eligible: false,
    commission_reason: "TEST fixture",
  }));
  const { data: seededRegistrations, error: regError } = await db.from("registrations").insert(rows).select("id");
  if (regError || !seededRegistrations?.length) throw new Error(`Could not seed registrations: ${regError?.message}`);
  // Brief 08: Admin -> Bookings opens one registration, health details hidden.
  const registrationId = seededRegistrations[0].id;

  // Brief 13: coach pay. Two TEST coaches (the lead is tied to the
  // test-coach login, so that login sees only their own pay), who coached
  // the three Saturdays already played, one month partly paid.
  const { data: staffRows } = await db.from("staff_members").select("id,account_key").in("account_key", ["test-coach"]);
  const coachLoginId = staffRows?.[0]?.id ?? null;
  const { data: coaches, error: coachError } = await db
    .from("coach_profiles")
    .insert([
      // Public and bookable with no open times, so the coaches page shows the
      // "add your weekly slots" prompt on this coach's own card (brief 16, C1).
      { organization_id: org.id, slug: "test-delete-coach-bex", display_name: `${MARK} Coach Bex`, nickname: "Coach Bex", member_type: "coach", active: true, public_visible: true, bookable: true, default_lead_pay_cents: 5000, staff_member_id: coachLoginId },
      { organization_id: org.id, slug: "test-delete-coach-dre", display_name: `${MARK} Coach Dre`, member_type: "coach", active: true, public_visible: false, bookable: false, default_assistant_pay_cents: 2500 },
    ])
    .select("id,slug");
  if (coachError || !coaches) throw new Error(`Could not seed coaches: ${coachError?.message}`);
  const bex = coaches.find((c) => c.slug === "test-delete-coach-bex")!.id;
  const dre = coaches.find((c) => c.slug === "test-delete-coach-dre")!.id;
  // Brief 31 (A): Dre is on the team with a staff row but no login yet, so
  // Team shows the red chips and Staff accounts offers "Give a login".
  const { data: dreRow, error: dreRowError } = await db.from("staff_members").insert({ organization_id: 1, name: `${MARK} Coach Zed`, role: "coach", responsibilities: "", active: true }).select("id").single();
  if (dreRowError || !dreRow) throw new Error(`Could not seed Dre's staff row: ${dreRowError?.message}`);
  await db.from("coach_profiles").update({ staff_member_id: dreRow.id }).eq("id", dre);
  // Brief 31 (B): a TEST place with its cost, used by the TEST class with
  // no field cost of its own, so Coach pay shows one "estimated from
  // location"; and a TEST place with no cost yet, for the operating map's
  // Missing list.
  const { data: places, error: placeError } = await db
    .from("locations")
    .insert([
      { organization_id: org.id, name: `${MARK} field`, map_label: "TEST area", address: "TEST address", active: true, cost_model: "per_hour", cost_cents: 4000, surface: "grass", private_sessions_ok: true, days_available: [6], hours_note: "TEST Saturday mornings" },
      { organization_id: org.id, name: `${MARK} gym`, map_label: "TEST area", address: "TEST address", active: true, cost_model: null, cost_cents: null, surface: null, private_sessions_ok: false, days_available: null, hours_note: null },
    ])
    .select("id,name");
  if (placeError || !places?.length) throw new Error(`Could not seed the TEST places: ${placeError?.message}`);
  const field = places.find((place) => place.name === `${MARK} field`)!;
  await db.from("programs").update({ default_lead_coach_id: bex, field_cost_cents_per_term: null, location_id: field.id }).eq("id", program.id);

  // Brief 31 (C): Bex works Mondays, Wednesdays and Fridays, with private
  // session rates and a day away; three TEST requests (Bex's, Dre's and one
  // for any coach) so the coach's inbox shows only Bex's; and Bex's
  // completed 30-minute session with its pay line.
  await db.from("coach_profiles").update({ working_days: [1, 3, 5], private_30_pay_cents: 2000, private_60_pay_cents: 3500 }).eq("id", bex);
  const weekAhead = new Date();
  weekAhead.setUTCDate(weekAhead.getUTCDate() + 7);
  while (weekAhead.getUTCDay() !== 1) weekAhead.setUTCDate(weekAhead.getUTCDate() + 1);
  const awayDay = iso(weekAhead);
  const { error: awayError } = await db.from("coach_availability").insert({ coach_id: bex, availability_date: awayDay, start_time: "00:00", end_time: "23:59", status: "blocked", location: "", note: "", created_by: MARK });
  if (awayError) throw new Error(`Could not seed Bex's day away: ${awayError.message}`);

  // The easy booking form (11 Dec 2026): the two private sessions that are
  // published on production (30 and 60 minutes), so the form shows its
  // segmented length buttons.
  const { data: haveServices } = await db.from("offerings").select("slug").eq("organization_id", org.id).in("slug", ["private-1on1", "private-60"]);
  const missing = [
    { slug: "private-1on1", name: "Private session · 30 min", price_cents: 3500, duration_minutes: 30 },
    { slug: "private-60", name: "Private session · 60 min", price_cents: 7000, duration_minutes: 60 },
  ].filter((row) => !(haveServices ?? []).some((have) => have.slug === row.slug));
  if (missing.length) {
    const { error: serviceError } = await db.from("offerings").insert(missing.map((row) => ({ ...row, summary: "TEST — delete.", organization_id: org.id, type: "service", price_unit: "per_session", min_children: 1, max_children: 1, is_published: true })));
    if (serviceError) throw new Error(`Could not seed the TEST private sessions: ${serviceError.message}`);
  }
  const { error: publishError } = await db.from("offerings").update({ is_published: true }).eq("organization_id", org.id).in("slug", ["private-1on1", "private-60"]);
  if (publishError) throw new Error(`Could not publish the TEST private sessions: ${publishError.message}`);
  // The prices live since 16 Dec 2026 (migration 202610280028): $40 for 30
  // minutes and $80 for 60, so the shots match what parents see.
  for (const [slug, cents] of [["private-1on1", 4000], ["private-60", 8000]] as const) {
    const { error: priceError } = await db.from("offerings").update({ price_cents: cents }).eq("organization_id", org.id).eq("slug", slug);
    if (priceError) throw new Error(`Could not set the TEST private session price: ${priceError.message}`);
  }
  // A second public, bookable TEST
  // coach with open times, like Coach Bex's on production (Mon, Wed and Fri
  // at 10, 11 and 12), and one in a later month for the calendar's arrows.
  const { data: kai, error: kaiError } = await db.from("coach_profiles").insert({ organization_id: org.id, slug: "test-delete-coach-kai", display_name: `${MARK} Coach Kai`, nickname: "Coach Kai", member_type: "coach", active: true, public_visible: true, bookable: true, working_days: [1, 3, 5] }).select("id").single();
  if (kaiError || !kai) throw new Error(`Could not seed the TEST coach with open times: ${kaiError?.message}`);
  const openDay = (offset: number) => { const day = new Date(weekAhead); day.setUTCDate(day.getUTCDate() + offset); return iso(day); };
  const openTimes = [0, 2, 4].flatMap((offset) => [["10:00 AM", "11:00 AM"], ["11:00 AM", "12:00 PM"], ["12:00 PM", "1:00 PM"]].map(([start, end]) => ({ coach_id: kai.id, availability_date: openDay(offset), start_time: start, end_time: end, status: "available", location: "Location to be agreed", note: "", created_by: MARK })));
  openTimes.push({ coach_id: kai.id, availability_date: openDay(35), start_time: "10:00 AM", end_time: "11:00 AM", status: "available", location: "Location to be agreed", note: "", created_by: MARK });
  const { error: openError } = await db.from("coach_availability").insert(openTimes);
  if (openError) throw new Error(`Could not seed the TEST open times: ${openError.message}`);
  const requestDay = new Date(weekAhead);
  requestDay.setUTCDate(requestDay.getUTCDate() + 2);
  const request = (n: number, coach: number | null, status: string, minutes: number) => ({
    reference_code: `FP-S-TEST${n}`, organization_id: org.id, preferred_coach_id: coach, assigned_coach_id: status === "completed" ? coach : null, request_type: "private_lesson",
    parent_name: `${MARK} Parent ${n}`, parent_email: `test-delete-private-${n}@test.portpass.local`, parent_phone: `242-555-01${10 + n}`,
    child_name: `${MARK} Child ${n}`, child_age: 8, requested_date: iso(requestDay), requested_start_time: "16:00", duration_minutes: minutes,
    location_preference: "", location_id: field.id, session_goal: "TEST first touch", notes: "", status, time_to_confirm: false,
  });
  const { data: requests, error: requestError } = await db.from("private_session_requests").insert([request(1, bex, "pending", 60), request(2, dre, "pending", 30), request(3, null, "pending", 60), request(4, bex, "completed", 30)]).select("id,reference_code");
  if (requestError || !requests) throw new Error(`Could not seed the TEST private sessions: ${requestError?.message}`);
  const done = requests.find((r) => r.reference_code === "FP-S-TEST4")!;
  const { error: payLineError } = await db.from("private_session_pay").insert({ organization_id: org.id, request_id: done.id, reference_code: "FP-S-TEST4", session_date: iso(requestDay), coach_id: bex, duration_minutes: 30, pay_cents: 2000, rate_basis: "rate_30", created_by: MARK });
  if (payLineError) throw new Error(`Could not seed the TEST pay line: ${payLineError.message}`);
  const { data: played } = await db.from("sessions").select("id,session_date").eq("term_id", term.id).lt("session_date", iso(nextSaturday)).order("session_date");
  const staffing = (played ?? []).flatMap((s, i) => [
    { session_id: s.id, coach_id: bex, role: "lead", pay_cents: 5000, paid_at: i === 0 ? now : null, created_by: MARK },
    { session_id: s.id, coach_id: dre, role: "assistant", pay_cents: 2500, paid_at: null, created_by: MARK },
  ]);
  if (staffing.length) {
    const { error: staffError } = await db.from("session_staff").insert(staffing);
    if (staffError) throw new Error(`Could not seed who coached: ${staffError.message}`);
  }
  // Two families paid: one of them brought in by PortPass (for the P&L).
  const { data: paidRegs } = await db.from("registrations").select("id,reference_code").eq("program_id", program.id).in("reference_code", ["FP-TEST-0001", "FP-TEST-0002"]);
  for (const reg of paidRegs ?? []) {
    await db.from("payments").insert({ registration_id: reg.id, amount_cents: 42000, method: "cash", status: "received", note: MARK, received_at: now });
    if (reg.reference_code === "FP-TEST-0001") await db.from("registrations").update({ commission_eligible: true }).eq("id", reg.id);
  }

  // Brief 31 (D): a shared Progress Passport for TEST child A (FP-TEST-0001),
  // start and end marks on every football skill and a note, so the
  // family's lookup shows it; the roster opens the others as drafts.
  const { data: childA } = await db.from("registrations").select("id").eq("program_id", program.id).eq("reference_code", "FP-TEST-0001").single();
  const { data: footballSkills } = await db.from("passport_skills").select("id").is("organization_id", null).eq("band", "football").order("sort_order");
  if (!childA || !footballSkills?.length) throw new Error("Could not find the TEST child or the passport skills");
  const { data: passport, error: passportError } = await db.from("passports").insert({ organization_id: org.id, registration_id: childA.id, band: "football", created_by: MARK }).select("id").single();
  if (passportError || !passport) throw new Error(`Could not seed the TEST passport: ${passportError?.message}`);
  const { error: marksError } = await db.from("passport_marks").insert(footballSkills.map((skill, i) => ({ passport_id: passport.id, skill_id: skill.id, start_score: 2 + (i % 2), end_score: 4 + (i % 2), updated_by: MARK })));
  if (marksError) throw new Error(`Could not seed the TEST marks: ${marksError.message}`);
  const { error: noteError } = await db.from("passport_notes").insert({ passport_id: passport.id, note: "TEST: much more confident on the ball this term. Keep practising the weaker foot.", updated_by: MARK });
  if (noteError) throw new Error(`Could not seed the TEST note: ${noteError.message}`);
  // Shared last: a shared passport can't change (the database refuses).
  const { error: shareError } = await db.from("passports").update({ status: "shared", shared_at: now, shared_by: MARK }).eq("id", passport.id);
  if (shareError) throw new Error(`Could not share the TEST passport: ${shareError.message}`);

  // Brief 05: the growth report. The TEST families registered before the
  // term began, one of them brought by PortPass; six children came to all
  // three Saturdays played, two came to none; and some views and taps of
  // the public pages, by source.
  await db.from("registrations").update({ submitted_at: new Date(`${iso(start)}T15:00:00Z`).toISOString() }).eq("program_id", program.id);
  await db.from("registrations").update({ is_new_family: true }).eq("program_id", program.id).eq("reference_code", "FP-TEST-0001");
  const { data: enrolled } = await db.from("registrations").select("id").eq("program_id", program.id).eq("registration_status", "confirmed").order("reference_code");
  const cameEveryWeek = (enrolled ?? []).slice(0, 6);
  const marks = (played ?? []).flatMap((s) => cameEveryWeek.map((r) => ({ registration_id: r.id, session_id: s.id, status: "present", marked_by: MARK })));
  if (marks.length) {
    const { error: markError } = await db.from("attendance").insert(marks);
    if (markError) throw new Error(`Could not seed attendance: ${markError.message}`);
  }
  const counted: Array<[string, string, number]> = [
    ["view", "qr", 46], ["view", "portpass_listing", 31], ["view", "instagram", 58], ["view", "unknown", 97],
    ["whatsapp_click", "qr", 5], ["whatsapp_click", "unknown", 9],
    ["register_click", "qr", 12], ["register_click", "instagram", 7], ["register_click", "unknown", 14],
    ["register_start", "qr", 8], ["register_start", "unknown", 11],
  ];
  const pageEvents = counted.flatMap(([event, source_channel, times]) => Array.from({ length: times }, () => ({ organization_id: org.id, path: "/sports-fitness/futprep-athletics", event, source_channel })));
  const { error: eventError } = await db.from("page_events").insert(pageEvents);
  if (eventError) throw new Error(`Could not seed page events: ${eventError.message}`);

  // Brief 08: one business waiting for review, one PortPass built for an
  // owner, and one suspended, so Admin -> Businesses shows each set of buttons.
  const stamp = new Date().toISOString();
  const { error: businessError } = await db.from("organizations").insert([
    { name: "TEST Padel Club (delete)", slug: "test-delete-padel-club", primary_category: "sports-fitness", status: "submitted", submitted_at: stamp, created_by_admin: false, created_at: stamp },
    { name: "TEST Party Rentals (delete)", slug: "test-delete-party-rentals", primary_category: "entertainment", status: "draft", created_by_admin: true, created_at: stamp },
    { name: "TEST Boat Tours (delete)", slug: "test-delete-boat-tours", primary_category: "tours", status: "suspended", created_by_admin: false, suspended_at: stamp, suspended_reason: "TEST reason", suspended_from: { status: "approved", is_published: false, is_directory_listed: false }, created_at: stamp },
  ]);
  if (businessError) throw new Error(`Could not seed businesses: ${businessError.message}`);

  // Brief 10: a live TEST business with three member perks, so the public
  // chips, the /perks page, the homepage row (shown from three) and the
  // business's own perk screen all have something to show.
  const { data: booth, error: boothError } = await db
    .from("organizations")
    .insert({ name: "TEST Photo Booth (delete)", slug: "test-delete-photo-booth", primary_category: "entertainment", status: "approved", one_liner: "TEST — delete. A photo booth, for screenshots only.", whatsapp_e164: "+12425550100", brand_color: "#7A3E9D", payment_methods: ["cash"], created_at: stamp })
    .select("id")
    .single();
  if (boothError || !booth) throw new Error(`Could not seed the TEST perk business: ${boothError?.message}`);
  const { error: boothOfferingError } = await db.from("offerings").insert({ organization_id: booth.id, type: "service", slug: "test-two-hour-booth", name: "TEST two-hour photo booth", summary: "TEST — delete.", price_cents: 30000, is_published: true });
  if (boothOfferingError) throw new Error(`Could not seed the TEST perk offering: ${boothOfferingError.message}`);
  const { error: boothLiveError } = await db.from("organizations").update({ is_published: true, is_directory_listed: true, status: "live" }).eq("id", booth.id);
  if (boothLiveError) throw new Error(`Could not publish the TEST perk business: ${boothLiveError.message}`);

  // Futprep's public PortPass page (10 Dec 2026, the futprep-live-* shots).
  // The seed makes organisation 1 after the migrations that give it its
  // listing, so on this throwaway database it has none: give it a TEST one,
  // two class cards with the old per-session prices (the page shows the
  // open term's instead) and publish it. Throwaway database only.
  const { data: futprepOfferings } = await db.from("offerings").select("slug").eq("organization_id", org.id);
  const haveOffering = new Set((futprepOfferings ?? []).map((row) => row.slug));
  const futprepClasses = [
    { slug: "lil-kickers", name: "Futprep Lil Kickers", price_cents: 3500, schedule_text: "Saturdays, 9:00-9:30 AM · TEST field", age_label: "1½–3" },
    { slug: "kickers", name: "Futprep Kickers", price_cents: 4500, schedule_text: "Saturdays, 10:00-10:45 AM · TEST field", age_label: "3–6" },
  ].filter((row) => !haveOffering.has(row.slug));
  if (futprepClasses.length) {
    const { error: futprepOfferingError } = await db.from("offerings").insert(futprepClasses.map((row, index) => ({
      organization_id: org.id, type: "program", ...row, price_unit: "per_session", summary: "TEST — delete.", term_start: "2026-09-05", term_end: "2026-12-05",
      action_url: `/futprep/register?program=${row.slug}`, sort_order: index + 1, is_published: true,
    })));
    if (futprepOfferingError) throw new Error(`Could not seed Futprep's TEST class cards: ${futprepOfferingError.message}`);
  }
  const { error: futprepLiveError } = await db.from("organizations").update({ primary_category: "sports-fitness", one_liner: "TEST — delete. Saturday football, for screenshots only.", whatsapp_e164: "+12425550101", is_published: true, is_directory_listed: true, status: "live" }).eq("id", org.id);
  if (futprepLiveError) throw new Error(`Could not publish Futprep's TEST listing: ${futprepLiveError.message}`);
  // Eight consent-confirmed gallery photos with the hero in the middle (HQ,
  // 12 Dec: the strip's photos hung into the band below, and the hero
  // repeated). Adult wedding photos from public/, never a child.
  const { count: futprepImageCount } = await db.from("organization_images").select("id", { count: "exact", head: true }).eq("organization_id", org.id);
  if (!futprepImageCount) {
    const gallery = [9, 10, 11, 12, 13, 14, 15, 16].map((n, index) => ({ organization_id: org.id, url: `/weddings/bahamas-by-the-sea/bws-${n}.webp`, alt: `${MARK} photo ${index + 1}`, sort_order: index + 1, consent_confirmed: true }));
    const { error: galleryError } = await db.from("organization_images").insert(gallery);
    if (galleryError) throw new Error(`Could not seed Futprep's TEST gallery: ${galleryError.message}`);
    const { error: heroError } = await db.from("organizations").update({ photo_consent_required: true, hero_image_url: gallery[3].url }).eq("id", org.id);
    if (heroError) throw new Error(`Could not set Futprep's TEST hero: ${heroError.message}`);
  }
  // A programme that isn't open yet (look B, 10 Dec 2026): its waitlist card
  // on the page, and one TEST parent on the desk's waitlist.
  const { data: comingProgramme, error: comingError } = await db
    .from("programs")
    .insert({ organization_id: org.id, slug: "test-delete-juniors", name: "Futprep TEST Juniors", program_type: "term", audience: "children", is_public: false, coming_soon: true, age_min: 6, age_max: 9, coed: true, location: "TEST field", day_of_week: "Saturday", start_time: "11:00 AM", end_time: "12:00 PM", capacity: 16, active: true })
    .select("id")
    .single();
  if (comingError || !comingProgramme) throw new Error(`Could not seed the TEST coming programme: ${comingError?.message}`);
  // One whose days and time are confirmed but its ages aren't (0026, as
  // Meridian Futsal): its card shows the schedule and no ages.
  const { error: scheduledError } = await db.from("programs").insert({ organization_id: org.id, slug: "test-delete-futsal", name: "TEST Futsal", program_type: "term", audience: "children", is_public: false, coming_soon: true, waitlist_show_ages: false, waitlist_show_schedule: true, waitlist_note: "TEST — Mainly for TEST school students.", age_min: 0, age_max: 18, coed: true, location: "TEST school", day_of_week: "Tuesdays and Thursdays", start_time: "3:45 PM", end_time: "4:30 PM", capacity: 1, active: true });
  if (scheduledError) throw new Error(`Could not seed the TEST scheduled coming programme: ${scheduledError.message}`);
  // A name that carries its ages, as Futprep's Fundamentals rows do: the
  // page shows "TEST Fundamentals" with an "Ages 3–5" tag (polish, 12 Dec).
  const { error: fundamentalsError } = await db.from("programs").insert({ organization_id: org.id, slug: "test-delete-fundamentals-3-5", name: "FutPrep TEST Fundamentals (ages 3-5)", program_type: "term", audience: "children", is_public: false, coming_soon: true, age_min: 3, age_max: 5, coed: true, location: "TEST field", day_of_week: "Saturday", start_time: "10:00 AM", end_time: "11:00 AM", capacity: 16, active: true });
  if (fundamentalsError) throw new Error(`Could not seed the TEST Fundamentals programme: ${fundamentalsError.message}`);
  const { error: interestError } = await db.from("programme_interest").insert({ organization_id: org.id, program_id: comingProgramme.id, parent_name: `${MARK} Parent`, parent_email: "waitlist-parent@example.com", parent_phone: "242-555-0103" });
  if (interestError) throw new Error(`Could not seed the TEST waitlist entry: ${interestError.message}`);
  const published = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();
  const { error: perkError } = await db.from("member_perks").insert([
    { organization_id: booth.id, title: "TEST 10% off your first booking", kind: "percent_off", percent: 10, first_booking_only: true, ends_on: "2099-12-31", status: "live", published_at: published(1) },
    { organization_id: booth.id, title: "TEST free prints for every guest", kind: "free_addon", addon_text: "prints for every guest", status: "live", published_at: published(2) },
    { organization_id: booth.id, title: "TEST members book 48 hours early", kind: "early_access", early_access_hours: 48, status: "live", published_at: published(3) },
    { organization_id: booth.id, title: "TEST $20 off (not published yet)", kind: "amount_off", amount_cents: 2000, status: "draft", published_at: null },
  ].map((perk) => ({ percent: null, amount_cents: null, addon_text: null, early_access_hours: null, first_booking_only: false, ends_on: null, ...perk })));
  if (perkError) throw new Error(`Could not seed member perks: ${perkError.message}`);

  // Brief 18, part G: a TEST business as Carv is today: approved, priced,
  // not public, a bright lime brand colour, no photo and no WhatsApp
  // number. Its preview shows the brand header and the Enquire form, and
  // Admin -> Businesses shows its Publish button.
  const { data: lime, error: limeError } = await db
    .from("organizations")
    .insert({ name: "TEST Lime Gym (delete)", slug: "test-delete-lime-gym", primary_category: "sports-fitness", status: "approved", one_liner: "TEST — delete. A gym with a lime brand colour, for screenshots only.", description: "TEST — delete. The About section, from the business's own description.\n\nA second paragraph, after a blank line, for screenshots only.", brand_color: "#E4FB3E", payment_methods: ["cash"], created_by_admin: true, created_at: stamp })
    .select("id")
    .single();
  if (limeError || !lime) throw new Error(`Could not seed the TEST lime business: ${limeError?.message}`);
  const { error: limeOfferingError } = await db.from("offerings").insert({ organization_id: lime.id, type: "service", slug: "test-speed-session", name: "TEST speed session", summary: "TEST — delete.", price_cents: 6000, price_unit: "per_session", is_published: true });
  if (limeOfferingError) throw new Error(`Could not seed the TEST lime offering: ${limeOfferingError.message}`);

  // Brief 18, part D: the live TEST business takes registrations for a
  // children's class and an adults' class, with how it gets paid set, so
  // its registration form (in its own purple) has something to show.
  const regDay = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const { data: regPrograms, error: regProgramError } = await db
    .from("programs")
    .insert([
      { organization_id: booth.id, slug: "test-delete-kids-dance", name: "TEST Kids Dance", program_type: "term", audience: "children", is_public: true, age_min: 4, age_max: 10, coed: true, location: "TEST studio, Nassau", day_of_week: "Saturday", start_time: "10:00 AM", end_time: "11:00 AM", capacity: 16, active: true },
      { organization_id: booth.id, slug: "test-delete-adult-fitness", name: "TEST Adult Fitness", program_type: "term", audience: "adults", is_public: true, age_min: 18, age_max: 99, coed: true, location: "TEST studio, Nassau", day_of_week: "Tuesday", start_time: "6:30 PM", end_time: "7:30 PM", capacity: 20, active: true },
    ])
    .select("id,slug");
  if (regProgramError || !regPrograms) throw new Error(`Could not seed the TEST registration programmes: ${regProgramError?.message}`);
  const { error: regTermError } = await db.from("program_terms").insert(regPrograms.map((program) => ({ program_id: program.id, name: "TEST Autumn term", start_date: regDay(-7), end_date: regDay(49), weekly_fee_cents: 2500, term_fee_cents: 18000, active: true })));
  if (regTermError) throw new Error(`Could not seed the TEST registration terms: ${regTermError.message}`);

  // A class paid by the month (10 Dec 2026, Tyra's Tutoring's pattern, the
  // tutor-month-* shots): a TEST tutor under Education & Tutoring (hidden,
  // migration 0023) with one class whose term is $1,600 with no weekly fee
  // and whose class card is priced $400 per month. The card is a "service",
  // as the Tutoring subsection saves every offering. Throwaway database only.
  const { data: tutor, error: tutorError } = await db
    .from("organizations")
    .insert({ name: "TEST Tutoring (delete)", slug: "test-delete-tutoring", primary_category: "education", subcategory: "tutoring", status: "approved", one_liner: "TEST — delete. An exam class, for screenshots only.", whatsapp_e164: "+12425550102", brand_color: "#1F5FA8", payment_methods: ["cash"], created_at: stamp })
    .select("id")
    .single();
  if (tutorError || !tutor) throw new Error(`Could not seed the TEST tutor: ${tutorError?.message}`);
  const tutorClass = { slug: "test-delete-exam-maths", name: "TEST Exam Maths" };
  const { error: tutorOfferingError } = await db.from("offerings").insert({ organization_id: tutor.id, type: "service", ...tutorClass, summary: "TEST — delete.", price_cents: 40000, price_unit: "per_month", schedule_text: "Fridays, 4:00-6:00 PM", age_min: 14, age_max: 17, action_url: `/education/test-delete-tutoring/register?program=${tutorClass.slug}`, is_published: true });
  if (tutorOfferingError) throw new Error(`Could not seed the TEST tutor's class card: ${tutorOfferingError.message}`);
  const { data: tutorProgram, error: tutorProgramError } = await db
    .from("programs")
    .insert({ organization_id: tutor.id, ...tutorClass, program_type: "term", audience: "children", is_public: true, age_min: 14, age_max: 17, coed: true, location: "Location to be confirmed", day_of_week: "Friday", start_time: "4:00 PM", end_time: "6:00 PM", capacity: 12, active: true })
    .select("id")
    .single();
  if (tutorProgramError || !tutorProgram) throw new Error(`Could not seed the TEST tutor's class: ${tutorProgramError?.message}`);
  const { error: tutorTermError } = await db.from("program_terms").insert({ program_id: tutorProgram.id, name: "TEST Term 1", start_date: regDay(14), end_date: regDay(126), weekly_fee_cents: 0, term_fee_cents: 160000, active: true });
  if (tutorTermError) throw new Error(`Could not seed the TEST tutor's term: ${tutorTermError.message}`);
  const { error: tutorLiveError } = await db.from("organizations").update({ is_published: true, is_directory_listed: true, status: "live" }).eq("id", tutor.id);
  if (tutorLiveError) throw new Error(`Could not publish the TEST tutor: ${tutorLiveError.message}`);
  // Rule 3 (Ponytail audit, 11 Oct, finding 3): one TEST child with a note
  // from the parent, so the registration record shows the note stays
  // hidden from anyone without the medical permission (PortPass staff too).
  const kidsDance = regPrograms.find((p) => p.slug === "test-delete-kids-dance")!;
  const { data: kidsTerm } = await db.from("program_terms").select("id").eq("program_id", kidsDance.id).single();
  const { data: businessRegistration, error: businessRegistrationError } = await db
    .from("registrations")
    .insert({ ...rows[0], reference_code: "TPB-TEST-0001", parent_phone: "+12425550125", organization_id: booth.id, program_id: kidsDance.id, term_id: kidsTerm!.id, child_name: `${MARK} Dancer`, additional_notes: "TEST — delete: a note from the parent", registration_status: "pending", payment_status: "pending", amount_due_cents: 18000 })
    .select("id")
    .single();
  if (businessRegistrationError || !businessRegistration) throw new Error(`Could not seed the TEST business registration: ${businessRegistrationError?.message}`);
  const { error: regPayError } = await db.from("organization_payment_settings").upsert({ organization_id: booth.id, reference_prefix: "TPB", accepted_methods: ["cash", "bank_transfer"], bank_name: "TEST Bank of Nassau", account_name: "TEST Photo Booth", account_number_last4: "0042", transfer_instructions: "TEST — transit 00000." }, { onConflict: "organization_id" });
  if (regPayError) throw new Error(`Could not seed the TEST payment settings: ${regPayError.message}`);

  // Brief 14: a TEST platform owner (the workflow puts this address in
  // PLATFORM_OWNER_EMAILS for the run) and five TEST leads for Admin -> Leads.
  const adminEmail = "test-delete-admin@test.portpass.local";
  const { error: adminError } = await db.auth.admin.createUser({ email: adminEmail, email_confirm: true });
  if (adminError) throw new Error(`Could not seed the TEST admin: ${adminError.message}`);

  // Brief 31 (A4): the TEST CEO login marked as Futprep's owner, with a
  // TEST PortPass sign-in on its email, so Admin -> People shows the
  // founder's "Give owner access" step and Staff accounts what it waits for.
  const ownerEmail = "test-delete-owner@test.portpass.local";
  const { data: ownerUser, error: ownerError } = await db.auth.admin.createUser({ email: ownerEmail, email_confirm: true });
  if (ownerError || !ownerUser.user) throw new Error(`Could not seed the TEST owner sign-in: ${ownerError?.message}`);
  const { error: ownerPersonError } = await db.from("people").insert({ name: `${MARK} Owner`, email: ownerEmail, auth_user_id: ownerUser.user.id });
  if (ownerPersonError) throw new Error(`Could not seed the TEST owner: ${ownerPersonError.message}`);
  const { error: ownerMarkError } = await db.from("staff_members").update({ is_owner: true, email: ownerEmail }).eq("organization_id", 1).eq("account_key", "test-ceo");
  if (ownerMarkError) throw new Error(`Could not mark the TEST owner: ${ownerMarkError.message}`);

  const reason = (key: string, label: string, points: number, why?: string) => ({ key, label, points, ...(why ? { why } : {}) });
  const leads = [
    {
      business_name: "TEST Party Rentals (delete)", section: "entertainment", area: "Nassau", island: "New Providence", what_they_do: "Tents, tables and chairs for hire",
      booking_method: "whatsapp_dm", prices_text: "Tents from $350", instagram_handle: "test_party_rentals", whatsapp_e164: "+12425550101", status: "new", source: "google_places", score: 85,
      score_reasons: [reason("books_by_dm", "Books by WhatsApp, DM or phone only", 25, "Bio says DM to book"), reason("publishes_prices", "Publishes prices", 15, "Caption: tents from $350"), reason("high_value", "High value ($300 or more)", 15), reason("posted_recently", "Posted in the last 30 days", 10), reason("real_demand", "Real demand", 10, "Caption: fully booked Saturday"), reason("section_we_fill", "A section we're filling", 10)],
      source_urls: ["https://maps.google.com/?cid=1", "https://www.instagram.com/test_party_rentals/"], google_rating: 4.7, google_rating_count: 37, next_step: "Call this week",
      draft_message: "Hi! I saw your tent setups in Nassau. How many times a day do you answer the same price question? I'm a founder of PortPass Bahamas. We'd build you a page with your prices, free to try for 30 days. Want to see it?",
    },
    {
      business_name: "TEST Swim School (delete)", section: "sports-fitness", area: "Cable Beach", island: "New Providence", what_they_do: "Children's swimming lessons",
      booking_method: "phone", whatsapp_e164: "+12425550102", status: "contacted", source: "founder", score: 60, warm_connection: true, last_contact_on: iso(new Date()), next_step: "Send the page preview",
      score_reasons: [reason("books_by_dm", "Books by WhatsApp, DM or phone only", 25), reason("publishes_prices", "Publishes prices", 15), reason("real_demand", "Real demand", 10), reason("warm_connection", "Warm connection", 10)],
    },
    {
      business_name: "TEST Beach Venue (delete)", section: "venues", area: "Love Beach", island: "New Providence", what_they_do: "Private beach for small events",
      booking_method: "instagram_dm", instagram_handle: "test_beach_venue", status: "replied", source: "inbound_form", score: 50, next_step: "Draft their page",
      score_reasons: [reason("books_by_dm", "Books by WhatsApp, DM or phone only", 25), reason("high_value", "High value ($300 or more)", 15), reason("limited_inventory", "Limited inventory", 10)],
    },
    {
      business_name: "TEST DJ Services (delete)", section: "entertainment", area: "Freeport", island: "Grand Bahama", what_they_do: "DJ and sound for weddings and parties",
      booking_method: "whatsapp_dm", status: "page_drafted", source: "referral", referral_code: "FUTPREP", score: 45, next_step: "Owner to check the draft",
      score_reasons: [reason("books_by_dm", "Books by WhatsApp, DM or phone only", 25), reason("posted_recently", "Posted in the last 30 days", 10), reason("section_we_fill", "A section we're filling", 10)],
    },
    {
      business_name: "TEST Boat Tours (delete)", section: "tours", area: "Exuma", island: "Exuma", what_they_do: "Half-day boat trips",
      booking_method: "website_booking", website_url: "https://testboattours.example/", status: "not_now", source: "tracker_import", priority: 3, score: 0, notes: "Already takes bookings on its own site.",
      score_reasons: [reason("publishes_prices", "Publishes prices", 15), reason("online_booking", "Already uses online booking", -30)],
    },
    // A bulk insert sends every column for every row, so the columns only
    // some leads set get their defaults here rather than null.
  ].map((lead) => ({ warm_connection: false, source_urls: [] as string[], ...lead, dedupe_key: lead.business_name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() }));
  const { data: seededLeads, error: leadError } = await db.from("leads").insert(leads).select("id,business_name");
  if (leadError || !seededLeads) throw new Error(`Could not seed leads: ${leadError?.message}`);
  const leadId = seededLeads.find((l) => l.business_name.startsWith("TEST Party Rentals"))!.id;

  // Brief 18, part C: two TEST businesses that signed up on the event form
  // (one ticked the WhatsApp box, one did not).
  const signups = [
    { business_name: "TEST Cake Studio (delete)", section: "entertainment", whatsapp_e164: "+12425550111", instagram_handle: "test_cake_studio", contact_name: "Test Owner", whatsapp_consent: true, whatsapp_consent_at: new Date().toISOString() },
    { business_name: "TEST Kayak Hire (delete)", section: "tours", whatsapp_e164: "+12425550112", instagram_handle: null, contact_name: "Test Person", whatsapp_consent: false, whatsapp_consent_at: null },
  ].map((lead) => ({ ...lead, status: "new", source: "event", event_code: "own2026", booking_method: "unknown", warm_connection: false, source_urls: [] as string[], dedupe_key: lead.business_name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() }));
  const { error: signupError } = await db.from("leads").insert(signups);
  if (signupError) throw new Error(`Could not seed event sign-ups: ${signupError.message}`);

  // Brief 08, build C: a few lines in the Messages log (test addresses,
  // never emailed), one server error and a backup that reported in.
  const { error: messageError } = await db.from("message_log").insert([
    { organization_id: org.id, template: "futprep_registration_received", recipient: "test-delete-parent-1@test.portpass.local", status: "delivered", detail: null },
    { organization_id: org.id, template: "futprep_payment_recorded", recipient: "test-delete-parent-2@test.portpass.local", status: "bounced", detail: "Bounced: Permanent." },
    { organization_id: org.id, template: "attendance_nudge", recipient: `${MARK} Coach Dre`, status: "skipped", detail: "No email address on this coach's staff account." },
    { organization_id: null, template: "business_approved", recipient: "test-delete-owner@test.portpass.local", status: "sent", detail: null },
  ]);
  if (messageError) throw new Error(`Could not seed the messages log: ${messageError.message}`);
  const { error: siteErrorError } = await db.from("site_errors").insert({ route: "/test-delete/[id]", route_type: "render", error_name: "TypeError", digest: "1234567890" });
  if (siteErrorError) throw new Error(`Could not seed a site error: ${siteErrorError.message}`);
  const { error: heartbeatError } = await db.from("site_content").upsert({ key: "backup_heartbeat", value: { at: new Date().toISOString(), ok: true } }, { onConflict: "key" });
  if (heartbeatError) throw new Error(`Could not seed the backup heartbeat: ${heartbeatError.message}`);

  // Brief 09: PortPass billing. A TEST account on this business with one
  // overdue invoice and one draft, and bank details so Send is allowed.
  const dayFromNow = (days: number) => new Date(Date.now() + days * 24 * 3600_000).toISOString().slice(0, 10);
  const { error: bankError } = await db.from("site_content").upsert({ key: "billing_bank", value: { bank: "TEST Bank", accountName: "PortPass Bahamas Technologies", accountNumber: "0000000", branch: "TEST Main" } }, { onConflict: "key" });
  if (bankError) throw new Error(`Could not seed the bank details: ${bankError.message}`);
  const { error: accountError } = await db.from("billing_accounts").upsert(
    { organization_id: org.id, plan_code: "growing", cycle: "monthly", price_cents: 12000, go_live_on: dayFromNow(-75), free_until: dayFromNow(-45), first_invoice_on: dayFromNow(-44), next_invoice_on: dayFromNow(17), status: "past_due", billing_email: "test-delete-billing@test.portpass.local", billing_whatsapp_e164: "+12425550100", agreement_signed_on: dayFromNow(-80), agreement_version: "TEST v1" },
    { onConflict: "organization_id" },
  );
  if (accountError) throw new Error(`Could not seed the billing account: ${accountError.message}`);
  const planLine = (label: string) => [{ description: `Growing plan, monthly: ${label}`, qty: 1, unit_cents: 12000, amount_cents: 12000, source: "plan" }];
  const overdue = await db.rpc("create_portpass_invoice", { p_organization_id: org.id, p_kind: "subscription", p_period_start: dayFromNow(-44), p_period_end: dayFromNow(-14), p_issued_on: dayFromNow(-44), p_due_on: dayFromNow(-30), p_lines: planLine("TEST first month"), p_status: "overdue" });
  const draft = await db.rpc("create_portpass_invoice", { p_organization_id: org.id, p_kind: "subscription", p_period_start: dayFromNow(-13), p_period_end: dayFromNow(16), p_issued_on: dayFromNow(0), p_due_on: dayFromNow(14), p_lines: planLine("TEST second month") });
  if (overdue.error || draft.error || !draft.data) throw new Error(`Could not seed the invoices: ${overdue.error?.message ?? draft.error?.message ?? "no draft"}`);

  // Brief 11: one of the five draft guides the migration adds, for its editor.
  const { data: guide, error: guideError } = await db.from("guides").select("id").eq("slug", "things-to-do-in-nassau-with-kids").single();
  if (guideError || !guide) throw new Error(`Could not find the seeded guide: ${guideError?.message ?? "none"}`);

  // Class feed (Nov 2026): two updates on the TEST class, and the TEST
  // platform owner as the parent of its eleventh child, so the "admin"
  // login also shows the parents' page /futprep/feed (confirmed: the feed
  // shows confirmed places only).
  const lastChild = seededRegistrations[seededRegistrations.length - 1].id;
  const { error: parentError } = await db.from("registrations").update({ parent_email: adminEmail, registration_status: "confirmed" }).eq("id", lastChild);
  if (parentError) throw new Error(`Could not link the TEST parent: ${parentError.message}`);
  const { error: postError } = await db.from("class_posts").insert([
    { organization_id: org.id, program_id: program.id, term_id: term.id, author_account: "test-coach", author_name: `${MARK} Coach`, emailed_count: 11, created_at: new Date(Date.now() - 86_400_000).toISOString(), body: "Welcome to the term!\n\nBring water and shin pads. We start at 10:00 sharp on the field by the gate." },
    { organization_id: org.id, program_id: program.id, term_id: term.id, author_account: "test-coach", author_name: `${MARK} Coach`, emailed_count: 11, created_at: new Date().toISOString(), body: "No class this Saturday because of the rain. See you next week." },
  ]);
  if (postError) throw new Error(`Could not seed the class updates: ${postError.message}`);

  // Staff invite links (migration 202610280027): one open invite whose
  // link the capture opens, and one used and waiting for approval.
  const inviteToken = () => randomBytes(18).toString("base64url");
  const joinToken = inviteToken();
  const pendingToken = inviteToken();
  for (const [token, inviteName] of [[joinToken, `${MARK} Invited Coach`], [pendingToken, `${MARK} New Coach`]] as const) {
    const { error: inviteError } = await db.rpc("create_staff_invite", { p_organization_id: 1, p_name: inviteName, p_role: "coach", p_token_hash: createHash("sha256").update(token).digest("hex"), p_created_by_staff_id: null, p_hours: 48 });
    if (inviteError) throw new Error(`Could not seed a TEST staff invite: ${inviteError.message}`);
  }
  const { error: pendingError } = await db.rpc("use_staff_invite", { p_token_hash: createHash("sha256").update(pendingToken).digest("hex"), p_account_key: "test-new-coach", p_pin_hash: pinHash, p_display_name: `${MARK} Coach Sam`, p_position_title: "Coach, Lil Kickers", p_bio: "TEST — delete. Played at school, coaching four years.", p_slug: "test-delete-coach-sam" });
  if (pendingError) throw new Error(`Could not seed the TEST pending invite: ${pendingError.message}`);

  writeFileSync(out, JSON.stringify({ joinToken, guideId: guide.id, billingOrgId: org.id, billingDraftId: Number(draft.data),  programId: program.id, termId: term.id, sessionId: session.id, sessionDate: session.session_date, adminEmail, leadId, registrationId, businessRegistrationId: businessRegistration.id }, null, 2));
  console.log(`Seeded TEST staff fixture: program ${program.id}, term ${term.id}, session ${session.id} on ${session.session_date}.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
