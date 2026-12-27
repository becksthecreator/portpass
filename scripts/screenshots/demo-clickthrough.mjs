// The shareholder demo click-through (HQ for Bex, 16 Dec 2026): four steps
// at phone (375px) and desk (1440px) width, on the invented data from
// seed-demo-clickthrough.ts.
//   1. A parent books a private session with Coach Jordan.
//   2. The coach's My times.
//   3. The desk sees the request.
//   4. The owners' page.
// Runs only against the throwaway local stack and the app on localhost. The
// parent's address is @example.com, which is never emailed (lib/email.ts).
import { mkdirSync } from "node:fs";
import { assertLocalSupabase } from "../../lib/localStackOnly.mjs";
import { chromium } from "playwright";

const BASE = process.env.SCREENSHOT_BASE_URL ?? "http://localhost:3000";
assertLocalSupabase();
if (!["localhost", "127.0.0.1"].includes(new URL(BASE).hostname)) throw new Error("Refusing to run against anything but the app on localhost.");
const PIN = process.env.SCREENSHOT_PIN;
if (!PIN) throw new Error("SCREENSHOT_PIN is not set.");
mkdirSync("demo", { recursive: true });

async function post(page, url, body) {
  return page.evaluate(async ({ url, body }) => {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: response.status };
  }, { url, body });
}

const browser = await chromium.launch();
const contexts = new Map();
async function pageFor(account, width) {
  const id = `${account}@${width}`;
  if (!contexts.has(id)) {
    const context = await browser.newContext(width === 1440 ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    if (account !== "parent") {
      await page.goto(`${BASE}/futprep/staff/login`, { waitUntil: "domcontentloaded", timeout: 60_000 });
      const signIn = await post(page, "/api/futprep/staff/session", { accountKey: account, pin: PIN });
      if (signIn.status !== 200) throw new Error(`Sign-in as ${account} returned ${signIn.status}`);
    }
    contexts.set(id, page);
  }
  return contexts.get(id);
}

// Step 1: the first open day is picked by the form; tap its first time and
// fill in who's coming. The 375px shot also sends it, so the desk has the
// request in step 3.
const fillBooking = (send) => async (page) => {
  await page.locator(".book-times button").first().click();
  await page.locator(".book-summary.is-set").waitFor({ timeout: 15_000 });
  await page.locator("input[name=parentName]").fill("Lena R.");
  await page.locator("input[name=parentPhone]").fill("242-555-0150");
  await page.locator("input[name=parentEmail]").fill("lena.r@example.com");
  await page.locator("input[name=childName]").fill("Ava");
  await page.locator(".book-chips button", { hasText: /^8$/ }).click();
  await page.waitForTimeout(400);
  if (send) {
    await page.locator(".private-session-submit").click();
    await page.locator(".book-next-step").waitFor({ timeout: 30_000 });
    await page.waitForTimeout(400);
  }
};

const STEPS = [
  // [file, account, path, focus, act]
  ["1a-parent-books-private-session", "parent", "/futprep/book?coach=demo-coach-jordan", ".book-summary", fillBooking(false)],
  ["1b-parent-request-sent", "parent", "/futprep/book?coach=demo-coach-jordan", ".book-next-step", fillBooking(true), true],
  ["2-coach-my-times", "demo-coach", "/futprep/staff/my-times", ".my-times", null],
  ["3-desk-sees-request", "demo-desk", "/futprep/staff/private-sessions", ".private-request-card:has-text(\"Ava, age\")", null],
  ["4-owners-page", "demo-ceo", "/futprep/staff/owners", ".owners-week", null],
];

const failed = [];
for (const width of [375, 1440]) {
  for (const [file, account, path, focus, act, send] of STEPS) {
    const name = `${file}-${width}`;
    try {
      // The request is sent once, at 375px; the 1440px set shows the form filled in.
      if (send && width === 1440) continue;
      const page = await pageFor(account, width);
      await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
      await page.locator(focus === ".book-next-step" ? ".book-times button" : focus).first().waitFor({ timeout: 60_000 });
      if (act) await act(page);
      await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
      await page.screenshot({ path: `demo/${name}.png`, fullPage: true });
      await page.locator(focus).first().scrollIntoViewIfNeeded();
      await page.screenshot({ path: `demo/${name}-viewport.png` });
      console.log(`captured ${name}`);
    } catch (error) {
      failed.push(name);
      console.error(`FAILED ${name}: ${error instanceof Error ? error.message.split("\n")[0] : error}`);
    }
  }
}
await browser.close();
if (failed.length) {
  console.error(`${failed.length} shot(s) failed: ${failed.join(", ")}`);
  process.exit(1);
}
