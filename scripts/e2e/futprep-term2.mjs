// One Futprep Term 2 registration, end to end, on a throwaway local
// Supabase stack with TEST data only (Bex via HQ, 11 Dec 2026). Never run
// against a preview or production: it signs in with the local stack's own
// key and writes rows. Every row it makes or changes is put back at the end.
//
// Checks, each photographed at 375px into ./screenshots/futprep-term2:
//   A. /futprep/register: picking Kickers after a Lil Kickers link moves the
//      address and the tab title to Kickers.
//   1. The parent's Done screen has the reference and Futprep's bank
//      transfer details, and no card wording.
//   2. The emails: the parent's confirmation, and the desk's new-
//      registration email (#352), each logged for the right address. The app
//      sends through Resend only; a TEST address is never emailed and the
//      Messages log says so, which is what is checked here. (Mailpit catches
//      the local stack's sign-in emails, not the app's.)
//   3. The staff list shows the child, pending and unpaid, and the desk can
//      mark it paid.
//   4. With a TEST admin login that has an email, a second registration's
//      desk email goes to that admin and not to PortPass's founders.

import { randomBytes, createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";
import { assertLocalSupabase } from "../../lib/localStackOnly.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const PIN = process.env.SCREENSHOT_PIN;
const OUT = "screenshots/futprep-term2";
if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY || !PIN) throw new Error("SUPABASE_URL, SUPABASE_SECRET_KEY and SCREENSHOT_PIN must be set (local stack only).");
// The shared guard (lib/localStackOnly.mjs) refuses any database but the
// local stack; the site under test must be local too.
assertLocalSupabase();
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(BASE)) throw new Error("This run is for a local stack only.");
mkdirSync(OUT, { recursive: true });

const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
// A never-emailed address whose refusal is written to the Messages log
// (lib/email.ts). An @example.com address is refused too, but silently, so
// there would be nothing to check.
const PARENT_EMAIL = "test-delete-term2-parent@test.portpass.local";
const PARENT_PHONE = "242-555-0177";
const CHILD = "TEST Term2 Child (delete)";
// The second registration, for check 4.
const PARENT_B_EMAIL = "test-delete-term2-parent-b@test.portpass.local";
const PARENT_B_PHONE = "242-555-0178";
const CHILD_B = "TEST Term2 Child B (delete)";
const DESK_EMAIL = "test-delete-term2-desk@test.portpass.local";
const DESK_TEMPLATES = ["futprep_registration_received", "futprep_registration_new_staff", "futprep_payment_recorded", "futprep_registration_confirmed"];
const BANK = { bank_name: "TEST Bank of Nassau (delete)", account_name: "TEST Futprep Athletics", account_number_last4: "0077", transfer_instructions: "TEST transit 00000 (delete)." };

const results = [];
const undo = [];
function record(id, name, pass, detail) {
  results.push({ id, name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"} ${id} ${name}${detail ? ` -- ${detail}` : ""}`);
}
async function photo(page, name) {
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
}
const must = (error, what) => { if (error) throw new Error(`${what}: ${error.message}`); };

async function setUp() {
  const { data: org, error: orgError } = await db.from("organizations").select("id").eq("slug", "futprep").single();
  must(orgError, "Futprep's TEST organisation");
  // Two Saturday classes, each with a Term 2 open now. Other terms of these
  // classes are switched off for the run and switched back after.
  const programs = {};
  for (const [slug, name, ageMin, ageMax] of [["lil-kickers", "Futprep Lil Kickers", 1, 3], ["kickers", "Futprep Kickers", 3, 6]]) {
    let { data: program } = await db.from("programs").select("id,is_public,active,age_min,age_max").eq("organization_id", org.id).eq("slug", slug).maybeSingle();
    if (program) {
      undo.push(() => db.from("programs").update({ is_public: program.is_public, active: program.active, age_min: program.age_min, age_max: program.age_max }).eq("id", program.id));
      must((await db.from("programs").update({ is_public: true, active: true, age_min: ageMin, age_max: ageMax }).eq("id", program.id)).error, `class ${slug}`);
    } else {
      const created = await db.from("programs").insert({ organization_id: org.id, slug, name, program_type: "term", audience: "children", is_public: true, active: true, age_min: ageMin, age_max: ageMax, coed: true, location: "TEST field (delete)", day_of_week: "Saturday", capacity: 20, start_time: "9:00 AM" }).select("id").single();
      must(created.error, `class ${slug}`);
      program = created.data;
      undo.push(() => db.from("programs").delete().eq("id", program.id));
    }
    const { data: others } = await db.from("program_terms").select("id").eq("program_id", program.id).eq("active", true);
    for (const other of others ?? []) {
      await db.from("program_terms").update({ active: false }).eq("id", other.id);
      undo.push(() => db.from("program_terms").update({ active: true }).eq("id", other.id));
    }
    const term = await db.from("program_terms").insert({ program_id: program.id, name: "Term 2", start_date: "2027-01-09", end_date: "2027-03-13", break_dates: [], weekly_fee_cents: slug === "kickers" ? 4500 : 3500, term_fee_cents: slug === "kickers" ? 40000 : 30000, registration_fee_cents: 0, active: true }).select("id").single();
    must(term.error, `Term 2 for ${slug}`);
    undo.push(() => db.from("program_terms").delete().eq("id", term.data.id));
    programs[slug] = { programId: program.id, termId: term.data.id };
  }
  // Futprep's bank transfer details, as a founder would set them (TEST).
  const { data: pay } = await db.from("organization_payment_settings").select("*").eq("organization_id", org.id).maybeSingle();
  must((await db.from("organization_payment_settings").upsert({ organization_id: org.id, reference_prefix: pay?.reference_prefix ?? "FP", accepted_methods: ["cash", "bank_transfer"], ...BANK }, { onConflict: "organization_id" })).error, "TEST payment settings");
  undo.push(() => (pay ? db.from("organization_payment_settings").upsert(pay, { onConflict: "organization_id" }) : db.from("organization_payment_settings").delete().eq("organization_id", org.id)));
  return { orgId: org.id, programs };
}

async function waitForLog(template, recipient, ms = 15000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const { data } = await db.from("message_log").select("status,detail,recipient").eq("template", template).eq("recipient", recipient).order("id", { ascending: false }).limit(1);
    if (data?.[0]) return data[0];
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return null;
}

// Fill in and send /futprep/register's form on the page as it stands.
async function register(page, { email, phone, child, photos }) {
  await page.getByLabel("Your name *").fill("TEST Term2 Parent (delete)");
  await page.locator(".tap-form input[type=tel]").first().fill(phone);
  await page.locator(".tap-form input[type=email]").fill(email);
  await page.getByLabel("Child’s name *").fill(child);
  await page.getByLabel("Child’s birthday *").fill("2022-10-01");
  await page.locator("label.tap-pill", { hasText: "Bank transfer" }).click();
  await page.locator("label.tap-pill", { hasText: "No photos or video" }).click();
  await page.locator(".tap-consent input[type=checkbox]").check();
  if (photos) await photo(page, `${photos}a-form-filled`);
  await page.locator("button.tap-submit").click();
  await page.locator(".tap-done").waitFor({ timeout: 20000 });
  if (photos) await photo(page, `${photos}b-done`);
  return page.locator(".tap-done").innerText();
}

async function main() {
  const startedAt = new Date().toISOString();
  const { orgId, programs } = await setUp();
  const browser = await chromium.launch();
  const parent = await browser.newPage({ viewport: { width: 375, height: 812 } });
  let registrationId = null;
  let reference = null;
  try {
    // A. The address and title follow the class picked.
    await parent.goto(`${BASE}/futprep/register?program=lil-kickers&term=${programs["lil-kickers"].termId}`, { waitUntil: "load" });
    const before = { search: await parent.evaluate(() => location.search), title: await parent.title() };
    await photo(parent, "A1-register-lil-kickers");
    await parent.getByRole("button", { name: "Change" }).click();
    await parent.locator("button.tap-card", { hasText: /^(?!.*Lil).*Futprep Kickers/ }).first().click();
    await parent.waitForTimeout(800);
    const after = { search: await parent.evaluate(() => location.search), title: await parent.title(), header: (await parent.locator(".futprep-program-brand b").first().textContent())?.trim() };
    await photo(parent, "A2-register-switched-to-kickers");
    record("A", "Lil Kickers -> Kickers moves the address, title and header", after.search.includes("program=kickers") && after.title.includes("Futprep Kickers") && !after.title.includes("Lil") && after.header === "FUTPREP KICKERS", `before ${before.search} "${before.title}"; after ${after.search} "${after.title}" header "${after.header}"`);

    // 1. Register (fictional parent and child), paying by bank transfer.
    const done = await register(parent, { email: PARENT_EMAIL, phone: PARENT_PHONE, child: CHILD, photos: "1" });
    reference = (await parent.locator(".tap-ref strong").textContent())?.trim() ?? null;
    const bankShown = [BANK.bank_name, BANK.account_name, BANK.account_number_last4].every((part) => done.includes(part));
    const cardWords = /\b(card|visa|mastercard|credit|debit)\b/i.test(done);
    record("1", "Done screen: reference and Futprep's bank transfer details, no card wording", Boolean(reference) && bankShown && !cardWords, `reference ${reference ?? "none"}; bank details ${bankShown ? "shown" : "missing"}; card wording ${cardWords ? "FOUND" : "none"}`);

    const { data: reg } = await db.from("registrations").select("id,registration_status,payment_status,program_id,term_id").eq("reference_code", reference).maybeSingle();
    registrationId = reg?.id ?? null;

    // 2. The emails, from the Messages log.
    const parentMail = await waitForLog("futprep_registration_received", PARENT_EMAIL);
    // Who the desk email should go to, worked out here by the same rule as
    // db/futprepRegistrationNotices.ts: Futprep's owners (org_owner members)
    // and its active admin, admin_registrar and CEO logins with an email;
    // only when there are none, PortPass's founders (PLATFORM_OWNER_EMAILS).
    const { data: ownerRows } = await db.from("organization_members").select("user_id").eq("organization_id", orgId).eq("role", "org_owner");
    const ownerEmails = [];
    for (const row of ownerRows ?? []) {
      const { data: user } = await db.auth.admin.getUserById(row.user_id);
      if (user?.user?.email) ownerEmails.push(user.user.email);
    }
    const { data: adminRows } = await db.from("staff_members").select("email").eq("organization_id", orgId).eq("active", true).in("role", ["admin", "admin_registrar", "ceo"]);
    const team = [...new Set([...ownerEmails, ...(adminRows ?? []).map((row) => row.email ?? "")].map((e) => e.trim().toLowerCase()).filter((e) => e.includes("@")))];
    const founders = [...new Set((process.env.PLATFORM_OWNER_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter((e) => e.includes("@")))];
    const expected = team.length > 0 ? team : founders;
    const deskLines = [];
    for (const address of expected) deskLines.push([address, await waitForLog("futprep_registration_new_staff", address, 10000)]);
    const { data: allDesk } = await db.from("message_log").select("recipient").eq("template", "futprep_registration_new_staff").eq("organization_id", orgId);
    const unexpected = [...new Set((allDesk ?? []).map((row) => row.recipient).filter((r) => !expected.includes(r)))];
    record("2a", "The parent's confirmation email is sent to the parent's address", Boolean(parentMail), parentMail ? `${parentMail.recipient}: ${parentMail.status} (${parentMail.detail ?? ""}); a TEST address is never emailed, so "skipped" with that reason is the send happening` : "no Messages log line");
    record("2b", `The desk's new-registration email goes to ${team.length > 0 ? "Futprep's owner, admin and CEO addresses" : "PortPass's founders (Futprep has no owner or admin email)"}, and only them`, expected.length > 0 && deskLines.every(([, line]) => Boolean(line)) && unexpected.length === 0, `expected ${expected.join(", ") || "(nobody)"}; logged ${deskLines.map(([a, line]) => `${a}: ${line ? line.status : "MISSING"}`).join("; ")}${unexpected.length ? `; ALSO to ${unexpected.join(", ")}` : ""}`);

    // 3. The staff list, then mark paid.
    record("3a", "The registration is on the right class and term, pending and unpaid", Boolean(reg) && reg.program_id === programs.kickers.programId && reg.term_id === programs.kickers.termId && reg.registration_status === "pending" && reg.payment_status === "pending", reg ? `${reg.registration_status} / ${reg.payment_status}, class ${reg.program_id === programs.kickers.programId ? "Kickers" : reg.program_id}, term ${reg.term_id === programs.kickers.termId ? "Term 2" : reg.term_id}` : "not found");
    const desk = await browser.newPage({ viewport: { width: 375, height: 812 } });
    await desk.goto(`${BASE}/futprep/staff/login`, { waitUntil: "load" });
    const signIn = await desk.evaluate(async (pin) => (await fetch("/api/futprep/staff/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accountKey: "test-desk", pin }) })).status, PIN);
    await desk.goto(`${BASE}/futprep/staff/admin`, { waitUntil: "load" });
    const listed = await desk.getByText(CHILD).first().isVisible().catch(() => false);
    await photo(desk, "3a-staff-list");
    record("3b", "The child is on the staff list", signIn === 200 && listed, `sign-in ${signIn}; ${listed ? "listed" : "not listed"}`);
    let paid = false;
    if (listed) {
      const row = desk.locator("article, li, tr, .registration-card, details").filter({ hasText: CHILD }).last();
      const select = row.locator("select").filter({ has: desk.locator('option[value="paid"]') }).first();
      if (await select.count()) {
        await select.selectOption("paid");
        await desk.waitForTimeout(1500);
      }
      const { data: again } = await db.from("registrations").select("payment_status").eq("id", registrationId).maybeSingle();
      paid = again?.payment_status === "paid";
      await photo(desk, "3c-marked-paid");
    }
    record("3c", "The desk can mark it paid", paid, paid ? "payment_status is paid" : "still not paid");
    await desk.close();

    // 4. Futprep has a team address: a TEST admin login with an email. A
    // second registration's desk email goes to that admin, not the founders.
    const added = await db.from("staff_members").insert({ organization_id: orgId, account_key: "test-term2-desk", name: "TEST Term2 Desk (delete)", role: "admin", email: DESK_EMAIL, pin_hash: createHash("sha256").update(randomBytes(16)).digest("hex"), responsibilities: "", active: true }).select("id").single();
    must(added.error, "TEST admin login");
    undo.push(() => db.from("staff_members").delete().eq("id", added.data.id));
    const teamB = [...new Set([...ownerEmails.map((e) => e.trim().toLowerCase()), ...(adminRows ?? []).map((row) => (row.email ?? "").trim().toLowerCase()), DESK_EMAIL].filter((e) => e.includes("@")))];
    const secondAt = new Date().toISOString();
    const second = await browser.newPage({ viewport: { width: 375, height: 812 } });
    await second.goto(`${BASE}/futprep/register?program=kickers&term=${programs.kickers.termId}`, { waitUntil: "load" });
    await register(second, { email: PARENT_B_EMAIL, phone: PARENT_B_PHONE, child: CHILD_B, photos: "4" });
    await second.close();
    const toDesk = await waitForLog("futprep_registration_new_staff", DESK_EMAIL, 10000);
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const { data: regB } = await db.from("registrations").select("reference_code").eq("child_name", CHILD_B).maybeSingle();
    const { data: deskB } = await db.from("message_log").select("recipient").eq("template", "futprep_registration_new_staff").eq("organization_id", orgId).gte("created_at", secondAt);
    const gotB = new Set((deskB ?? []).map((row) => row.recipient));
    const missingB = teamB.filter((address) => !gotB.has(address));
    const strayB = [...gotB].filter((address) => !teamB.includes(address));
    const foundersB = [...gotB].filter((address) => founders.includes(address) && !teamB.includes(address));
    record("4", "With a team address on file, the desk email goes to Futprep's team, not PortPass's founders", Boolean(regB) && Boolean(toDesk) && missingB.length === 0 && strayB.length === 0, `reference ${regB?.reference_code ?? "none"}; expected ${teamB.join(", ")}; ${DESK_EMAIL}: ${toDesk ? toDesk.status : "MISSING"}; founders ${foundersB.length ? `ALSO emailed (${foundersB.join(", ")})` : "not emailed"}${missingB.length ? `; MISSING ${missingB.join(", ")}` : ""}${strayB.length ? `; ALSO to ${strayB.join(", ")}` : ""}`);
  } catch (error) {
    record("X", "The run stopped", false, error instanceof Error ? error.message : String(error));
    await photo(parent, "X-where-it-stopped").catch(() => {});
  } finally {
    await browser.close();
    // Put everything back: the registration and its rows, the emails' log
    // lines, then the classes, terms and payment settings.
    if (registrationId) {
      for (const table of ["payments", "attendance", "registration_events"]) await db.from(table).delete().eq("registration_id", registrationId).then(() => {}, () => {});
      await db.from("registrations").delete().eq("id", registrationId);
    }
    for (const child of [CHILD, CHILD_B]) {
      const { data: rows } = await db.from("registrations").select("id").eq("child_name", child);
      for (const row of rows ?? []) {
        for (const table of ["payments", "attendance", "registration_events"]) await db.from(table).delete().eq("registration_id", row.id).then(() => {}, () => {});
        await db.from("registrations").delete().eq("id", row.id);
      }
    }
    // Only this run's log lines.
    await db.from("message_log").delete().in("template", DESK_TEMPLATES).eq("organization_id", orgId).gte("created_at", startedAt);
    for (const step of undo.reverse()) await step();
  }
  writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));
  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length} of ${results.length} checks passed.`);
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
