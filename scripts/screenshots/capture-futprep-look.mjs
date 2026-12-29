// Futprep's owner and staff screens before and after its look (Bex, 28 Dec
// 2026: "also do the same for the futprep dash board"), at 375 and 1440.
// FUTPREP_LABEL=main shoots main's build (before); FUTPREP_LABEL=branch this
// branch's (after). Signed in as the TEST Futprep owner and the TEST CEO
// staff login from seed-owner-theme-fixture.ts (one-run SCREENSHOT_PIN).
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
const OUT = "futprep-look";
mkdirSync(`${OUT}/regions`, { recursive: true });
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);

const SITE = [".site-shell-header", ".site-shell-footer"];
const STAFF = [".staff-workspace-header"];
const owner = `/business/${futprep.slug}`;
// [name, path, PortPass chrome on it, open the void panel]
const SCREENS = [
  ["owner-home", owner, SITE],
  ["owner-registrations", `${owner}/registrations`, SITE],
  ["owner-payments", `${owner}/payments`, SITE],
  ["owner-request", `${owner}/payments/${futprep.requestId}`, SITE, true],
  ["account", "/account", SITE],
  ["staff-home", "/futprep/staff/ceo", STAFF],
  ["staff-registrations", "/futprep/staff/admin", STAFF],
  ["staff-payments", "/futprep/staff/payments", STAFF],
  ["staff-request", `/futprep/staff/payments/${futprep.requestId}`, STAFF, true],
];

const post = (page, path, body) => page.evaluate(async ([p, b]) => (await fetch(p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) })).status, [path, body]);

// Both sign-ins once per run, their cookies reused by every page.
let signedIn = null;
async function signedInContext(browser, options) {
  if (!signedIn) {
    const first = await browser.newContext();
    const page = await first.newPage();
    const { data, error } = await db.auth.admin.generateLink({ type: "magiclink", email: futprep.ownerEmail });
    if (error || !data?.properties?.email_otp) throw new Error(`Could not issue a sign-in code: ${error?.message ?? "no code"}`);
    await page.goto(`${BASE}/login`, { waitUntil: "load" });
    const ownerStatus = await post(page, "/api/auth/verify", { email: futprep.ownerEmail, token: data.properties.email_otp });
    if (ownerStatus !== 200) throw new Error(`Owner sign-in returned ${ownerStatus}`);
    const staffStatus = await post(page, "/api/futprep/staff/session", { accountKey: futprep.ceo, pin: PIN });
    if (staffStatus !== 200) throw new Error(`Staff sign-in returned ${staffStatus}`);
    signedIn = await first.storageState();
    await first.close();
  }
  return browser.newContext({ ...options, storageState: signedIn });
}

const failures = [];
const browser = await chromium.launch();
for (const width of [375, 1440]) {
  const context = await signedInContext(browser, width === 1440 ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  try {
    for (const [name, path, chrome, openVoid] of SCREENS) {
      const shot = `${name}-${LABEL}-${width}`;
      try {
        await page.goto(`${BASE}${path}`, { waitUntil: "networkidle", timeout: 60_000 });
        if (new URL(page.url()).pathname !== path) throw new Error(`${name} went to ${new URL(page.url()).pathname}`);
        await settle(page);
        const themed = (await page.locator("[data-owner-theme]").count()) > 0;
        if (themed !== (LABEL === "branch")) throw new Error(`${name} should ${LABEL === "branch" ? "" : "not "}be in Futprep's look`);
        if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) throw new Error(`${name} scrolls sideways at ${width}`);
        if (openVoid) await page.locator("details.preq-danger > summary").first().click();
        await shoot(page, `${OUT}/${shot}.png`);
        await shootChrome(page, `${OUT}/regions`, `${LABEL}-${width}`, name, chrome);
        console.log(`captured ${shot}`);
      } catch (error) {
        failures.push(shot);
        console.error(`FAILED ${shot}: ${error instanceof Error ? error.message.split("\n")[0] : error}`);
      }
    }
  } finally {
    await context.close();
  }
}
await browser.close();
if (failures.length) process.exitCode = 1;
