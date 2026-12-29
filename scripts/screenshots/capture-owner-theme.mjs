// The owner screens before and after the business's own look (Bex, 28 Dec
// 2026), at 375 and 1440, signed in as the TEST owner from
// seed-owner-theme-fixture.ts. "before" is the same business with its
// layout unset (PortPass's look, as every other business has); "after" is
// the classes layout. Local stack and localhost only. No button that sends
// anything is pressed, and no single registration is opened (its page
// holds the details that never go in a screenshot). Writes ./owner-theme.
import { mkdirSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { assertLocalSupabase } from "../../lib/localStackOnly.mjs";
import { chromium } from "playwright";

const BASE = process.env.SCREENSHOT_BASE_URL ?? "http://localhost:3000";
assertLocalSupabase();
if (!["localhost", "127.0.0.1"].includes(new URL(BASE).hostname)) throw new Error("Refusing to run against anything but the app on localhost.");
const fixture = JSON.parse(readFileSync(process.env.SCREENSHOT_FIXTURE, "utf8"));
// NO_THEME_LABEL=main|branch: HQ's proof that nothing moved for a business
// with no theme. The same business with its layout unset, shot on main's
// build and then on this branch's, into ./no-theme (compare-no-theme.mjs).
const NO_THEME = process.env.NO_THEME_LABEL ?? "";
if (NO_THEME && !["main", "branch"].includes(NO_THEME)) throw new Error("NO_THEME_LABEL is main or branch.");
const OUT = NO_THEME ? "no-theme" : "owner-theme";
mkdirSync(`${OUT}/regions`, { recursive: true });
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);

const SCREENS = [
  ["home", `/business/${fixture.slug}`],
  ["registrations", `/business/${fixture.slug}/registrations`],
  ["payments", `/business/${fixture.slug}/payments`],
  ["settings", `/business/${fixture.slug}/settings`],
  ["account", "/account"],
];

async function signIn(page) {
  const { data, error } = await db.auth.admin.generateLink({ type: "magiclink", email: fixture.ownerEmail });
  if (error || !data?.properties?.email_otp) throw new Error(`Could not issue a sign-in code: ${error?.message ?? "no code"}`);
  await page.goto(`${BASE}/login`, { waitUntil: "load" });
  const status = await page.evaluate(async (body) => (await fetch("/api/auth/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).status, { email: fixture.ownerEmail, token: data.properties.email_otp });
  if (status !== 200) throw new Error(`Owner sign-in returned ${status}`);
}

// One sign-in per run, its cookies reused by every page: sign-in is rate
// limited, and the workflow runs this script three times.
let signedIn = null;
async function ownerContext(browser, options) {
  if (!signedIn) {
    const first = await browser.newContext();
    await signIn(await first.newPage());
    signedIn = await first.storageState();
    await first.close();
  }
  return browser.newContext({ ...options, storageState: signedIn });
}

// Fonts loaded, every shown image decoded, and the header's shown logo (a
// <picture>: mark under 520px, full logo above) the right one for the width.
// Waits on state, not time.
async function settle(page) {
  await page.waitForFunction(async () => {
    await document.fonts.ready;
    const shown = [...document.images].filter((img) => img.getClientRects().length > 0);
    await Promise.all(shown.map((img) => img.decode().catch(() => {})));
    const logo = shown.find((img) => img.closest(".site-shell-brand"));
    return shown.every((img) => img.complete) && (!logo || (window.innerWidth <= 519) === logo.currentSrc.includes("mark"));
  }, null, { timeout: 15_000, polling: 250 });
}

// A whole-page shot without Playwright's fullPage capture: in one run in
// three, that capture repainted the header with the phone logo at 1440
// (3,177 pixels on the business home) after the page had settled with the
// full one. Instead the viewport is made as tall as the page, the page is
// settled again at that size, and a plain shot is taken; then the viewport
// goes back.
// With a selector, the shot is clipped to that element's box, measured at
// the shot's own size, in whole device pixels inside the box (the themed
// page ends at the footer, so a rounded-up clip would be cut short there and
// not on the plain page).
async function shoot(page, path, selector) {
  const viewport = page.viewportSize();
  const height = await page.evaluate(() => Math.ceil(document.documentElement.scrollHeight));
  await page.setViewportSize({ width: viewport.width, height: Math.max(height, viewport.height) });
  await page.evaluate(() => window.scrollTo(0, 0));
  await settle(page);
  const clip = selector
    ? await page.evaluate((sel) => {
        const rect = document.querySelector(sel).getBoundingClientRect();
        const dpr = window.devicePixelRatio;
        const top = Math.ceil(rect.top * dpr) / dpr;
        return { x: rect.left, y: top, width: Math.floor(rect.width), height: Math.floor((rect.bottom - top) * dpr) / dpr };
      }, selector)
    : undefined;
  await page.screenshot({ path, ...(clip ? { clip } : {}) });
  await page.setViewportSize(viewport);
}

const failures = [];
const browser = await chromium.launch();
for (const phase of NO_THEME ? [NO_THEME] : ["before", "after"]) {
  const set = await db.from("organizations").update({ identity_layout: phase === "after" ? "classes" : null }).eq("id", fixture.organizationId);
  if (set.error) throw new Error(set.error.message);
  for (const width of [375, 1440]) {
    const context = await ownerContext(browser, width === 1440 ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    try {
      for (const [name, path] of SCREENS) {
        try {
          await page.goto(`${BASE}${path}`, { waitUntil: "networkidle", timeout: 60_000 });
          // Before any shot: fonts loaded and every shown image decoded, and
          // the header's shown logo (a <picture>: mark under 520px, full logo
          // above) the right one for the width. Waits on state, not time.
          await settle(page);
          const themed = (await page.locator("[data-owner-theme]").count()) > 0;
          // The account takes the look because this owner owns one such business.
          if (themed !== (phase === "after")) throw new Error(`${name} should ${phase === "after" ? "" : "not "}be in the business's look`);
          if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) throw new Error(`${name} scrolls sideways at ${width}`);
          await page.waitForTimeout(600);
          if (name === "home") console.log(`logo ${name}-${phase}-${width}: ${JSON.stringify(await page.evaluate(() => ({
            w: window.innerWidth,
            mark: matchMedia("(max-width: 519px)").matches,
            imgs: [...document.querySelectorAll(".site-shell-brand img")].map((img) => ({ src: img.currentSrc.split("/").pop(), shown: getComputedStyle(img.closest("picture")).display, box: Math.round(img.getBoundingClientRect().width) })),
          })))}`);
          await shoot(page, `${OUT}/${name}-${phase}-${width}.png`);
          // HQ: on a themed business, PortPass's header and footer stay
          // PortPass's. Each is shot alone so before and after can be compared
          // pixel by pixel (compare-no-theme.mjs owner-theme/regions before after).
          if (!NO_THEME) {
            // The themed page's content is a different height, so the footer
            // would start at a different (part-)pixel and its text would
            // anti-alias differently. For these shots only, the page's own
            // content is hidden: header and footer then sit at the same place
            // in both looks, still inside the themed page, and each is clipped
            // to its own box. Last thing on this screen; the next one reloads.
            await page.evaluate(() => {
              const footer = document.querySelector(".site-shell-footer");
              for (const el of footer.parentElement.children) if (!el.matches(".site-shell-header, .site-shell-footer")) el.style.display = "none";
              window.scrollTo(0, 0);
            });
            for (const region of ["header", "footer"]) {
              await shoot(page, `${OUT}/regions/${name}-${region}-${phase}-${width}.png`, `.site-shell-${region}`);
            }
          }
          console.log(`captured ${name}-${phase}-${width}`);
        } catch (error) {
          failures.push(`${name}-${phase}-${width}`);
          console.error(`FAILED ${name}-${phase}-${width}: ${error instanceof Error ? error.message.split("\n")[0] : error}`);
        }
      }
    } finally {
      await context.close();
    }
  }
}
await browser.close();
if (failures.length) process.exitCode = 1;
