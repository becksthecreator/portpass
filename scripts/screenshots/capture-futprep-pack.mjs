// The Futprep shareholder pack: eight screens, each at 375px and 1440px,
// on TEST data with neutral demo labels. Runs against `next start` on
// localhost with the throwaway
// local Supabase stack seeded by seed-test-data.ts, seed-staff-fixture.ts
// and seed-futprep-pack-fixture.ts (.github/workflows/
// futprep-pack-screenshots.yml). Staff sign in with the one-run PIN the
// workflow generated (never printed); the demo parent signs in with a code
// the local stack issues. Writes PNGs to ./screenshots (an artifact, never
// committed). Nothing is emailed: every address is @example.com or
// @test.portpass.local (lib/email.ts), and no update is posted.
import { mkdirSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { assertLocalSupabase } from "../../lib/localStackOnly.mjs";
import { chromium } from "playwright";
import { assertPackLocalOnly } from "../../lib/packLocalOnly.mjs";

const BASE = process.env.SCREENSHOT_BASE_URL ?? "http://localhost:3000";
// A secret key issues the sign-in codes here, so this only ever runs
// against a local Supabase stack and the app on localhost.
assertLocalSupabase();
assertPackLocalOnly();
if (!["localhost", "127.0.0.1"].includes(new URL(BASE).hostname)) throw new Error("Refusing to run against anything but the app on localhost.");
const PIN = process.env.SCREENSHOT_PIN;
if (!PIN) throw new Error("SCREENSHOT_PIN is not set.");
const fixture = JSON.parse(readFileSync(process.env.SCREENSHOT_FIXTURE, "utf8"));
if (!fixture.packParentEmail) throw new Error("Run seed-futprep-pack-fixture.ts first.");
mkdirSync("screenshots", { recursive: true });

const field = (page, label) => page.locator(`label:has-text("${label}")`).first().locator("input, select, textarea").last();

// Shot 2: a demo child registered for Term 2 on the three-tap form, paying
// the whole term by bank transfer, so the Done screen shows "How to pay".
// A different demo family at each width (the form refuses a duplicate).
function registerTestChild(n) {
  const letter = String.fromCharCode(65 + n);
  return async (page) => {
    // Lil Kickers ($340 a term), by name, not by position.
    await page.locator(".tap-card").filter({ hasText: "Futprep Lil Kickers" }).first().click();
    await page.locator(".tap-form").waitFor();
    await field(page, "Your name *").fill(`Parent ${letter} Demo`);
    await field(page, "Phone *").fill(`24255501${30 + n}`);
    await field(page, "Email").fill(`demo-parent-${letter.toLowerCase()}@example.com`);
    await field(page, "Child’s name *").fill(`Player ${letter} Demo`);
    await field(page, "Age *").selectOption("2");
    // Lil Kickers counts months too: 2 years and 0 months.
    const months = page.locator('label:has-text("and months") select');
    if (await months.count()) await months.selectOption("0");
    await page.locator("fieldset").filter({ hasText: "Pay *" }).locator("label").last().click(); // the whole term
    await page.locator("fieldset").filter({ hasText: "How *" }).locator("label").filter({ hasText: "Bank transfer" }).click();
    await page.locator("fieldset").filter({ hasText: "Photos and video" }).locator("label").last().click(); // no photos
    await page.locator(".tap-consent input").check();
    await page.locator(".tap-submit").click();
    await page.locator(".tap-done").waitFor({ timeout: 30_000 });
  };
}

// Shot 5: the coach picks the demo class and writes an update. It is not
// posted, so nothing is emailed.
async function draftUpdate(page) {
  const picker = page.locator(".class-feed-pick select");
  await picker.selectOption(`${fixture.programId}:${fixture.termId}`);
  await page.locator(".class-feed-list").waitFor({ timeout: 30_000 });
  await page.locator("#class-feed-body").fill("Great effort on Saturday, everyone. This week we work on passing with both feet. Bring water and shin pads.");
}

// Shot 6, rule 3: the roster with every child's safety notes closed.
async function rosterClosed(page) {
  await page.locator(".coach-roster").waitFor({ timeout: 30_000 });
  if (await page.locator(".coach-roster details[open]").count()) throw new Error("A child's safety notes are open on the roster.");
}

// [name, account, path, element to wait for and frame, act before the shot,
// element to frame instead (the roster: from its first child's card)]
// Accounts: "anon" a visitor, "parent" the demo parent, anything else a
// staff PIN login. Every shot is taken at 375px and again at 1440px.
const SHOTS = [
  ["01-register-term2", "anon", "/futprep/register", ".tap-cards", null],
  ["02-done-how-to-pay", "anon", "/futprep/register", ".tap-done", registerTestChild],
  ["03-account-coming-up", "parent", "/account", ".account-week", null],
  ["04-parent-class-updates", "parent", "/futprep/feed", ".parent-feed-list", null],
  ["05-coach-posts-update", "test-coach", "/futprep/staff/feed", ".class-feed-form", draftUpdate],
  ["06-coach-roster", "test-coach", `/futprep/staff/coach?session=${fixture.sessionId}`, ".coach-roster", rosterClosed, ".coach-roster article"],
  ["07-ceo-overview", "test-ceo", "/futprep/staff/ceo", ".ceo-summary-grid", null],
  ["08-growth-report", "test-ceo", "/futprep/staff/growth", ".growth-panel", null],
];
// The demo families after the seeded ones: one at each width.
const FAMILY_AT = { 375: Number(fixture.nextLetter ?? 12), 1440: Number(fixture.nextLetter ?? 12) + 1 };

async function post(page, url, body) {
  return page.evaluate(async ({ url, body }) => {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: response.status, data: await response.json().catch(() => ({})) };
  }, { url, body });
}

async function staffSignIn(page, account) {
  await page.goto(`${BASE}/futprep/staff/login`, { waitUntil: "networkidle" });
  const signIn = await post(page, "/api/futprep/staff/session", { accountKey: account, pin: PIN });
  if (signIn.status !== 200) throw new Error(`Sign-in as ${account} returned ${signIn.status}`);
}

async function parentSignIn(page) {
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);
  const { data, error } = await supabase.auth.admin.generateLink({ type: "magiclink", email: fixture.packParentEmail });
  if (error || !data?.properties?.email_otp) throw new Error(`Could not issue a sign-in code: ${error?.message ?? "no code"}`);
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  const verified = await post(page, "/api/auth/verify", { email: fixture.packParentEmail, token: data.properties.email_otp });
  if (verified.status !== 200) throw new Error(`Parent sign-in returned ${verified.status}`);
  // The account's name (made at first sign-in if the seed could not), so
  // /account greets the parent rather than asking. Local stack only.
  if (fixture.packParentName && data.user?.id) await supabase.from("profiles").update({ full_name: fixture.packParentName, name_from_email: false }).eq("user_id", data.user.id);
}

const browser = await chromium.launch();
// One signed-in browser context per account and width.
const contexts = new Map();
async function pageFor(account, width) {
  const key = `${account}@${width}`;
  if (!contexts.has(key)) {
    const context = await browser.newContext(width === 1440 ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    if (account === "parent") await parentSignIn(page);
    else if (account !== "anon") await staffSignIn(page, account);
    contexts.set(key, { context, page });
  }
  return contexts.get(key).page;
}

// A failed shot is reported, the rest are still taken, and the job fails
// at the end.
const failed = [];
try {
  for (const width of [375, 1440]) {
    for (const [name, account, path, focus, act, frame] of SHOTS) {
      const file = `futprep-pack-${name}-${width}`;
      const started = Date.now();
      try {
        const page = await pageFor(account, width);
        await page.goto(`${BASE}${path}`, { waitUntil: "networkidle", timeout: 60_000 });
        if (act) await (act === registerTestChild ? registerTestChild(FAMILY_AT[width]) : act)(page);
        await page.locator(focus).first().waitFor({ timeout: 30_000 });
        await page.screenshot({ path: `screenshots/${file}.png`, fullPage: true });
        // The frame starts at the top of the part that matters (a long
        // roster included), just below any sticky header.
        // Instant, not smooth (a smooth scroll is cut short), and clear of
        // any header that stays on screen (the staff header does).
        await page.locator(frame ?? focus).first().evaluate((el) => {
          const covered = [...document.querySelectorAll("header")]
            .filter((h) => ["sticky", "fixed"].includes(getComputedStyle(h).position))
            .reduce((most, h) => Math.max(most, h.getBoundingClientRect().height), 0);
          window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - covered - 16), behavior: "instant" });
        });
        await page.waitForTimeout(300);
        await page.screenshot({ path: `screenshots/${file}-viewport.png` });
        console.log(`captured ${file} (${Date.now() - started} ms)`);
      } catch (error) {
        failed.push(file);
        console.error(`FAILED ${file} after ${Date.now() - started} ms: ${error instanceof Error ? error.message.split("\n")[0] : error}`);
      }
    }
  }
  if (failed.length) {
    console.error(`${failed.length} shot(s) failed: ${failed.join(", ")}`);
    process.exitCode = 1;
  }
} finally {
  for (const { context } of contexts.values()) await context.close();
  await browser.close();
}
