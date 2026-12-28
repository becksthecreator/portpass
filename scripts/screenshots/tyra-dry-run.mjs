// Tyra's Tutoring go-live dry run (tandem job 19): her page, then the whole
// register form from the first step to Done, at 375px and 1440px, after the
// runbook has run on the throwaway local stack. The TEST parent's address
// is @test.portpass.local (never emailed, lib/email.ts) and the phone is
// 242-555-01xx. No health detail is typed: those fields stay empty.
import { mkdirSync } from "node:fs";
import { assertLocalSupabase } from "../../lib/localStackOnly.mjs";
import { chromium } from "playwright";

const BASE = process.env.SCREENSHOT_BASE_URL ?? "http://localhost:3000";
assertLocalSupabase();
if (!["localhost", "127.0.0.1"].includes(new URL(BASE).hostname)) throw new Error("Refusing to run against anything but the app on localhost.");
const OUT = "tyra";
mkdirSync(OUT, { recursive: true });

const PAGE = "/education/tyras-tutoring";
const REGISTER = `${PAGE}/register?program=bgcse-biology-mastery-programme-2027`;

const browser = await chromium.launch();
const failed = [];

async function shot(page, name) {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  console.log(`captured ${name}`);
}

async function next(page, name) {
  await page.getByRole("button", { name: /Continue/ }).click();
  const error = page.locator(".form-error");
  if (await error.count()) throw new Error(`Stopped at ${name}: ${await error.first().innerText()}`);
}

for (const width of [375, 1440]) {
  const context = await browser.newContext(width === 1440 ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const n = (step) => `${step}-${width}`;
  try {
    await page.goto(`${BASE}${PAGE}`, { waitUntil: "networkidle", timeout: 60_000 });
    // Step 5d: the classes layout in her colours, like Futprep's page.
    const hero = page.locator(".cl-hero h1");
    // (The headings are uppercased by CSS, so match without case.)
    if (!(await hero.count()) || !/tyra/i.test(await hero.innerText())) throw new Error("Her page should be the classes layout with her name in the hero.");
    const classCard = await page.locator(".cl-card").first().innerText();
    for (const text of ["All ages", "Online", "Up to 10", "$400 a month"]) if (!classCard.includes(text)) throw new Error(`Class card should say "${text}": ${classCard.replace(/\s+/g, " ")}`);
    if ((await page.locator(".cl-steps li").count()) !== 3) throw new Error("How it works should have three steps.");
    const register = await page.locator(".cl-hero a.cl-btn").first().getAttribute("href");
    if (!register?.includes("/register?program=bgcse-biology-mastery-programme-2027")) throw new Error(`Hero Register should go to her form: ${register}`);
    if (await page.locator(".cl img[src='']").count()) throw new Error("No empty image frames.");
    await page.waitForTimeout(1200); // the hero's entrance finishes
    await shot(page, n("1-page"));

    await page.goto(`${BASE}${REGISTER}`, { waitUntil: "networkidle", timeout: 60_000 });
    await shot(page, n("2-form-class"));
    const card = page.locator("label.choice-card").filter({ hasText: "BGCSE" }).first();
    if (await card.count()) await card.click();
    // All ages (Bex, 28 Dec): the class line says so, with no "Ages 0–99".
    const line = await card.innerText();
    if (!line.includes("All ages") || /Ages \d/.test(line)) throw new Error(`Class line should say "All ages": ${line.replace(/\s+/g, " ")}`);
    await next(page, "class");

    await page.getByLabel("Full name *").fill(`TEST Parent ${width}`);
    await page.getByLabel("Relationship *").fill("Mother");
    await page.getByLabel("Email *").fill(`test-delete-tyra-${width}@test.portpass.local`);
    await page.locator('label:has-text("Phone *") input').last().fill("2425550140");
    await page.locator("select").filter({ hasText: "Choose one" }).first().selectOption({ index: 1 });
    await shot(page, n("3-form-you"));
    await next(page, "you");

    await page.getByLabel("Child full name *").fill(`TEST Student ${width}`);
    await page.getByLabel("Date of birth *").fill(width === 375 ? "2011-06-15" : "1990-01-01"); // a 15-year-old, and an adult learner: neither is turned away
    await page.getByLabel("Gender *").selectOption("Prefer not to say");
    await page.getByLabel("Authorized pickup person(s) *").fill("TEST: not needed, online class");
    await shot(page, n("4-form-student"));
    await next(page, "student");

    await page.getByLabel("Emergency contact name *").fill("TEST Contact");
    await page.locator('label:has-text("Emergency contact phone *") input').last().fill("2425550141");
    await shot(page, n("5-form-health"));
    await next(page, "health");

    await page.getByLabel("No, I do not give permission").check();
    await page.locator('input[type="checkbox"]').last().check();
    await page.locator(".signature-field input").fill(`TEST Parent ${width}`);
    await shot(page, n("6-form-consent"));
    await page.getByRole("button", { name: /Submit registration|Join the waitlist/ }).click();
    await page.locator("h1").filter({ hasText: /on the list|waitlist/ }).first().waitFor({ timeout: 30_000 });
    await shot(page, n("7-done"));
  } catch (error) {
    failed.push(width);
    console.error(`FAILED at ${width}: ${error instanceof Error ? error.message.split("\n")[0] : error}`);
    await page.screenshot({ path: `${OUT}/failed-${width}.png`, fullPage: true }).catch(() => {});
  } finally {
    await context.close();
  }
}
await browser.close();
if (failed.length) process.exitCode = 1;
