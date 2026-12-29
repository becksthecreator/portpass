// Futprep's owner and staff screens before and after its look (Bex, 28 Dec
// 2026: "also do the same for the futprep dash board"), at 375 and 1440.
// FUTPREP_LABEL=main shoots main's build (before); FUTPREP_LABEL=branch this
// branch's (after). Signed in as the TEST Futprep owner and the TEST CEO, or
// the TEST coach (no medical view), staff logins from
// seed-owner-theme-fixture.ts (one-run SCREENSHOT_PIN); the sign-in, join and
// wrong-password screens signed out. The join screen opens with the seed's
// TEST invite; a wrong password is tried once, on an account that doesn't exist.
// Local stack and localhost only. No button that sends anything is pressed,
// and no single registration is opened (its page holds the details that
// never go in a screenshot); the void panel of a TEST payment request is
// opened only to show its button. Writes ./futprep-look, with PortPass's
// header, footer and the staff bar shot alone in ./futprep-look/regions.
import { mkdirSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { assertLocalSupabase } from "../../lib/localStackOnly.mjs";
import { basename } from "node:path";
import { chromium } from "playwright";
import { settle, shoot, shootChrome } from "./owner-look-shots.mjs";

const BASE = process.env.SCREENSHOT_BASE_URL ?? "http://localhost:3000";
assertLocalSupabase();
if (!["localhost", "127.0.0.1"].includes(new URL(BASE).hostname)) throw new Error("Refusing to run against anything but the app on localhost.");
const LABEL = process.env.FUTPREP_LABEL ?? "";
if (!["main", "branch"].includes(LABEL)) throw new Error("FUTPREP_LABEL is main or branch.");
const PIN = process.env.SCREENSHOT_PIN;
if (!PIN) throw new Error("SCREENSHOT_PIN is not set.");
// The fixture is the seed's own file, and what it gives is checked before it
// goes into a URL: Futprep's slug, and a request id that is a plain number.
const FIXTURE = process.env.SCREENSHOT_FIXTURE ?? "";
if (basename(FIXTURE) !== "owner-theme-fixture.json") throw new Error("SCREENSHOT_FIXTURE is the seed's owner-theme-fixture.json.");
const { futprep } = JSON.parse(readFileSync(FIXTURE, "utf8"));
if (futprep?.slug !== "futprep") throw new Error("The fixture is not Futprep's.");
if (!/^[1-9][0-9]{0,15}$/.test(String(futprep.requestId))) throw new Error("The fixture's request id is not a number.");
if (futprep.ceo !== "test-look-ceo" || futprep.coach !== "test-look-coach") throw new Error("The fixture's staff logins are not the TEST ones.");
if (!/^[A-Za-z0-9_-]{24}$/.test(String(futprep.inviteToken))) throw new Error("The fixture's invite token is not one.");
const OUT = "futprep-look";
mkdirSync(`${OUT}/regions`, { recursive: true });
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);

const SITE = [".site-shell-header", ".site-shell-footer"];
const STAFF = [".staff-workspace-header"];
const owner = `/business/${futprep.slug}`;
// [name, path, PortPass chrome on it, who is signed in, what to do first]
const SCREENS = [
  ["owner-home", owner, SITE, "ceo"],
  ["owner-registrations", `${owner}/registrations`, SITE, "ceo"],
  ["owner-payments", `${owner}/payments`, SITE, "ceo"],
  ["owner-request", `${owner}/payments/${futprep.requestId}`, SITE, "ceo", "void"],
  ["account", "/account", SITE, "ceo"],
  ["staff-home", "/futprep/staff/ceo", STAFF, "ceo"],
  ["staff-registrations", "/futprep/staff/admin", STAFF, "ceo"],
  ["staff-payments", "/futprep/staff/payments", STAFF, "ceo"],
  ["staff-request", `/futprep/staff/payments/${futprep.requestId}`, STAFF, "ceo", "void"],
  ["staff-change-pin", "/futprep/staff/change-pin", STAFF, "ceo"],
  ["staff-coach", "/futprep/staff/coach", STAFF, "coach"],
  ["staff-my-days", "/futprep/staff/my-days", STAFF, "coach"],
  ["staff-my-times", "/futprep/staff/my-times", STAFF, "coach"],
  ["staff-login", "/futprep/staff/login", [], "none"],
  ["staff-login-error", "/futprep/staff/login", [], "none", "wrong-password"],
  ["staff-join", "/futprep/staff/join", [], "none", "invite"],
];

const post = (page, path, body) => page.evaluate(async ([p, b]) => (await fetch(p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) })).status, [path, body]);

// Each sign-in once per run, its cookies reused by every page: the owner with
// the CEO staff login, or the coach staff login alone.
const signedIn = {};
async function signIn(browser, who) {
  const first = await browser.newContext();
  const page = await first.newPage();
  await page.goto(`${BASE}/login`, { waitUntil: "load" });
  if (who === "ceo") {
    const { data, error } = await db.auth.admin.generateLink({ type: "magiclink", email: futprep.ownerEmail });
    if (error || !data?.properties?.email_otp) throw new Error(`Could not issue a sign-in code: ${error?.message ?? "no code"}`);
    const ownerStatus = await post(page, "/api/auth/verify", { email: futprep.ownerEmail, token: data.properties.email_otp });
    if (ownerStatus !== 200) throw new Error(`Owner sign-in returned ${ownerStatus}`);
  }
  const staffStatus = await post(page, "/api/futprep/staff/session", { accountKey: who === "ceo" ? futprep.ceo : futprep.coach, pin: PIN });
  if (staffStatus !== 200) throw new Error(`Staff sign-in (${who}) returned ${staffStatus}`);
  const state = await first.storageState();
  await first.close();
  return state;
}
async function contextFor(browser, who, options) {
  if (who === "none") return browser.newContext(options);
  signedIn[who] ??= await signIn(browser, who);
  return browser.newContext({ ...options, storageState: signedIn[who] });
}

// Before the shot: the void panel, the TEST invite, or one wrong password.
async function prepare(page, step) {
  if (step === "void") await page.locator("details.preq-danger > summary").first().click();
  if (step === "invite") await page.locator(".staff-login-shell form input").first().waitFor({ timeout: 20_000 });
  if (step === "wrong-password") {
    const form = page.locator("form.staff-login-form");
    await form.locator("input[autocomplete=username]").fill("test-look-nobody");
    await form.locator("input[type=password]").fill("not-the-password");
    await form.locator("button[type=submit]").click();
    await form.locator(".form-error").waitFor({ timeout: 20_000 });
  }
}

const failures = [];
const browser = await chromium.launch();
for (const width of [375, 1440]) {
  const viewport = width === 1440 ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  for (const [name, path, chrome, who, step] of SCREENS) {
    const shot = `${name}-${LABEL}-${width}`;
    let context;
    try {
      context = await contextFor(browser, who, viewport);
      const page = await context.newPage();
      try {
        await page.goto(`${BASE}${path}${step === "invite" ? `#${futprep.inviteToken}` : ""}`, { waitUntil: "networkidle", timeout: 60_000 });
        if (new URL(page.url()).pathname !== path) throw new Error(`${name} went to ${new URL(page.url()).pathname}`);
        await settle(page);
        const themed = (await page.locator("[data-owner-theme]").count()) > 0;
        if (themed !== (LABEL === "branch")) throw new Error(`${name} should ${LABEL === "branch" ? "" : "not "}be in Futprep's look`);
        if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) throw new Error(`${name} scrolls sideways at ${width}`);
        await prepare(page, step);
        // Rule 3: no child's health, allergy, medication or emergency detail
        // in a shot. The TEST coach has no medical view; this checks it.
        if (await page.evaluate(() => !!document.querySelector(".coach-medical-flag") || /\b(Allergies|Medical|Medications|Special needs|Emergency|Authorized pickup):/.test(document.body.innerText))) throw new Error(`${name} shows a health or emergency detail`);
        await shoot(page, `${OUT}/${shot}.png`);
        if (chrome.length) await shootChrome(page, `${OUT}/regions`, `${LABEL}-${width}`, name, chrome);
        console.log(`captured ${shot}`);
      } finally {
        await page.close();
      }
    } catch (error) {
      failures.push(shot);
      console.error(`FAILED ${shot}: ${error instanceof Error ? error.message.split("\n")[0] : error}`);
    } finally {
      await context?.close();
    }
  }
}
await browser.close();
if (failures.length) process.exitCode = 1;
