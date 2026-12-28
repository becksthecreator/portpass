// Captures staff and admin pages at phone width for the staff screenshot
// job. Runs against `next start` on localhost with the TEST fixture from
// seed-staff-fixture.ts. Staff pages: signs in with the one-run PIN the
// workflow generated (never printed). Admin pages: signs in as the TEST
// platform owner through the real routes (a one-time code issued by the
// local Supabase stack, then an authenticator code computed here from the
// secret that enrolment returns). Writes PNGs to ./screenshots.
import { createHmac } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { assertLocalSupabase } from "../../lib/localStackOnly.mjs";
import { chromium } from "playwright";

const BASE = process.env.SCREENSHOT_BASE_URL ?? "http://localhost:3000";
// A secret key issues the sign-in codes here, so this only ever runs
// against a local Supabase stack and the app on localhost.
assertLocalSupabase();
if (!["localhost", "127.0.0.1"].includes(new URL(BASE).hostname)) throw new Error("Refusing to run against anything but the app on localhost.");
const PIN = process.env.SCREENSHOT_PIN;
const fixture = JSON.parse(readFileSync(process.env.SCREENSHOT_FIXTURE, "utf8"));
if (!PIN) throw new Error("SCREENSHOT_PIN is not set.");
mkdirSync("screenshots", { recursive: true });

// Brief 27 (C): the Saturday registration before and after, walked with
// TEST details on the local stack. A sixth item on a shot is a function
// that drives the page before the picture is taken.
const TEST_PARENT = { name: "TEST Parent (delete)", phone: "2425550123", email: "test-delete-parent@example.com" };
const field = (page, label) => page.locator(`label:has-text("${label}")`).first().locator("input, select, textarea").last();
async function classicContinue(page) {
  await page.getByRole("button", { name: "Continue →" }).click();
  await page.waitForTimeout(300);
}
// Fills the classic form up to (not including) the given step, 1 to 5.
function classicTo(step) {
  return async (page) => {
    if (step >= 2) {
      await field(page, "Full name *").fill(TEST_PARENT.name);
      await field(page, "Relationship *").fill("Mother");
      await field(page, "Email *").fill(TEST_PARENT.email);
      await field(page, "Phone *").fill(TEST_PARENT.phone);
      await field(page, "How did you hear").selectOption("qr");
      await classicContinue(page);
    }
    if (step >= 3) {
      await field(page, "Child full name *").fill("TEST Child (delete)");
      await field(page, "Date of birth *").fill("2021-03-01");
      await field(page, "Gender *").selectOption("Female");
      await field(page, "Authorized pickup").fill(TEST_PARENT.name);
      await classicContinue(page);
    }
    if (step >= 4) {
      await field(page, "Emergency contact name *").fill("TEST Contact (delete)");
      await field(page, "Emergency contact phone *").fill("2425550124");
      await classicContinue(page);
    }
    if (step >= 5) {
      await page.locator(".choice-section").filter({ hasText: "Payment plan" }).locator("label").first().click();
      await page.locator(".choice-section").filter({ hasText: "Payment method" }).locator("label").first().click();
      await classicContinue(page);
    }
  };
}
// The three-tap form: Pick is the page; Who is one tap; Done is the TEST
// registration itself, on the throwaway database.
// A TEST child about four and a quarter: inside the seeded class ages.
const TEST_BIRTHDAY = (() => { const d = new Date(); d.setUTCMonth(d.getUTCMonth() - 51); return d.toISOString().slice(0, 10); })();
async function quickWho(page) {
  await page.locator(".tap-card").first().click();
  await page.locator(".tap-form").waitFor();
}
// The same child in the same term is refused as a duplicate, so a later
// shot of the Done screen registers a TEST child of its own.
async function quickDone(page, childName = "TEST Child (delete)") {
  await quickWho(page);
  await field(page, "Your name *").fill(TEST_PARENT.name);
  await field(page, "Phone *").fill(TEST_PARENT.phone);
  await field(page, "Child’s name *").fill(childName);
  await field(page, "Child’s birthday *").fill(TEST_BIRTHDAY);
  for (const legend of ["Pay *", "How *", "Photos and video"]) await page.locator("fieldset").filter({ hasText: legend }).locator("label").last().click();
  await page.locator(".tap-consent input").check();
  await page.locator(".tap-submit").click();
  await page.locator(".tap-done").waitFor({ timeout: 30_000 });
}

// Parent home, PR 1: the same, with the TEST parent's @example.com email,
// so the done screen offers sign-in for class updates (never emailed: lib/email.ts).
async function quickDoneWithEmail(page) {
  await quickWho(page);
  await field(page, "Email").fill(TEST_PARENT.email);
  await field(page, "Your name *").fill(TEST_PARENT.name);
  await field(page, "Phone *").fill(TEST_PARENT.phone);
  await field(page, "Child’s name *").fill("TEST Child (delete)");
  await field(page, "Child’s birthday *").fill(TEST_BIRTHDAY);
  for (const legend of ["Pay *", "How *", "Photos and video"]) await page.locator("fieldset").filter({ hasText: legend }).locator("label").last().click();
  await page.locator(".tap-consent input").check();
  await page.locator(".tap-submit").click();
  await page.locator(".tap-done").waitFor({ timeout: 30_000 });
}

// [file name, account, path, element to also capture on its own, link to press first]
// account "admin" is the TEST platform owner; "anon" is a visitor; "demo"
// is a visitor who pressed "Open the demo"; anything else is a staff PIN
// account. An account ending "@1440" is the same account on a 1440px-wide
// screen. The fifth item, when there is one, is pressed after the page
// loads and the screen it opens is the one captured.
// The strip under the coaches: its photos loaded, none of them the hero,
// at most four, and none reaching outside it. The shot fails otherwise.
async function checkStrip(page) {
  await page.locator(".fm-strip").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => [...document.querySelectorAll(".fm-strip img")].every((img) => img.complete && img.naturalWidth > 0), null, { timeout: 30_000 });
  const problem = await page.evaluate(() => {
    const strip = document.querySelector(".fm-strip").getBoundingClientRect();
    const imgs = [...document.querySelectorAll(".fm-strip img")];
    const hero = document.querySelector(".fm-hero-photo")?.getAttribute("src");
    if (imgs.length === 0 || imgs.length > 4) return `${imgs.length} photos in the strip`;
    if (hero && imgs.some((img) => img.getAttribute("src") === hero)) return "the hero is in the strip";
    const out = imgs.find((img) => { const r = img.getBoundingClientRect(); return r.bottom > strip.bottom + 1 || r.right > strip.right + 1; });
    return out ? "a photo reaches outside the strip" : null;
  });
  if (problem) throw new Error(problem);
}

// Adon's look review (8 Dec 2026): close the Browse dropdown before a
// 1440px page shot, so it never covers the page.
const closeBrowseMenu = async (page) => {
  await page.keyboard.press("Escape");
  await page.mouse.move(720, 880);
  await page.locator(".nav-item.is-open").waitFor({ state: "detached", timeout: 5_000 }).catch(() => {});
};

// No step of its own: the shot then waits for its focus element, so a page
// that checks something after it loads is shot once it has the answer.
const settled = async () => {};

// The easy booking form: tap the first open time; then a child's age,
// another child and the optional details; then send a TEST request (TEST
// addresses only: never emailed).
const pickTime = async (page) => {
  await page.locator(".book-times button").first().click();
  await page.locator(".book-summary.is-set").waitFor({ timeout: 10_000 });
  // Let the pressed button's colour change (140 ms) finish before the shot.
  await page.waitForTimeout(400);
};
// My times (private sessions PR 1): Mon and Wed, 10 AM and 4 PM, for the
// live count; then add them and block the first one.
const pickOpenTimes = async (page) => {
  for (const label of ["Mon", "Wed"]) {
    const chip = page.locator(".my-times-chips button", { hasText: new RegExp(`^${label}$`) });
    if ((await chip.getAttribute("aria-pressed")) !== "true") await chip.click();
  }
  for (const time of ["10:00 AM", "4:00 PM"]) await page.locator(".my-times-chips button", { hasText: new RegExp(`^${time}$`) }).click();
  await page.waitForTimeout(400);
};
const addAndBlockOpenTime = async (page) => {
  await pickOpenTimes(page);
  await page.locator(".my-times .primary-button").click();
  await page.locator(".my-times-slots button.is-available").first().waitFor({ timeout: 15_000 });
  await page.locator(".my-times-slots button.is-available").first().click();
  await page.locator(".my-times-slots button.is-blocked").first().waitFor({ timeout: 15_000 });
  await page.waitForTimeout(400);
};
const addChildAndDetails = async (page) => {
  await pickTime(page);
  await page.locator(".book-chips button", { hasText: /^7$/ }).click();
  await page.locator(".book-add").click();
  await page.locator(".book-extra input").first().fill("TEST Sam");
  await page.locator(".book-extra input").nth(1).fill("5");
  await page.locator(".book-details-toggle").click();
};
const sendBooking = async (page) => {
  await pickTime(page);
  await page.locator("input[name=parentName]").fill("TEST Parent Book (delete)");
  await page.locator("input[name=parentPhone]").fill("242-555-0150");
  await page.locator("input[name=parentEmail]").fill("test-delete-book@test.portpass.local");
  await page.locator("input[name=childName]").fill("TEST Mia");
  await page.locator(".book-chips button", { hasText: /^8$/ }).click();
  await page.locator(".private-session-submit").click();
  await page.locator(".book-next-step").waitFor({ timeout: 30_000 });
};

const SHOTS = [
  ["brief12-roster-coaches-today-375", "test-coach", `/futprep/staff/coach?session=${fixture.sessionId}`, ".coach-ratio"],
  // Brief 13: Alex's Coach pay view, a coach's own view, and who coached.
  ["brief13-coach-pay-ceo-375", "test-ceo", "/futprep/staff/pay", null],
  ["brief13-coach-pay-coach-375", "test-coach", "/futprep/staff/pay", null],
  ["brief13-roster-who-coached-375", "test-coach", `/futprep/staff/coach?session=${fixture.sessionId}`, ".coach-staff"],
  // Brief 16: the coach's own card on the public coaches page, with the
  // "add your weekly slots" prompt; the Team page's photo upload.
  ["brief16-coaches-own-prompt-375", "test-coach", "/futprep/coaches", ".coach-own-prompt"],
  ["brief16-team-photo-upload-375", "test-ceo", "/futprep/staff/team", ".team-photo-actions"],
  // Brief 31 (A): Team with the red "No email" / "No password yet" chips, Staff
  // accounts (owner button, medical switch, give a login), and the
  // registration record for an admin login without the medical switch.
  ["brief31-team-chips-375", "test-ceo", "/futprep/staff/team", ".flag-missing"],
  ["brief31-accounts-375", "test-ceo", "/futprep/staff/accounts", ".team-without-login"],
  ["brief31-registration-no-medical-375", "test-desk", `/futprep/staff/admin/${fixture.registrationId}`, ".detail-panel-wide"],
  ["brief31-roster-no-health-375", "test-coach", `/futprep/staff/coach?session=${fixture.sessionId}`, ".coach-roster details[open]", ".coach-roster details > summary"],
  ["brief31-admin-futprep-owner-375", "admin", "/admin/people", "#futprep-owner"],
  // Brief 31 (B): Locations (and one place's edit form), the operating
  // map at phone and desk width, and Coach pay's field cost estimated
  // from the place.
  ["brief31-locations-375", "test-ceo", "/futprep/staff/locations", ".team-manager-grid"],
  ["brief31-locations-edit-375", "test-desk", "/futprep/staff/locations", ".location-edit[open]", ".location-edit > summary"],
  ["brief31-ops-375", "test-ceo", "/futprep/staff/ops", ".ops-missing"],
  ["brief31-ops-1440", "test-desk", "/futprep/staff/ops", ".ops-missing"],
  // Staff invite links (migration 202610280027): the desk's invites and the
  // approval list, the join form a link opens (token after "#"), and a
  // link that no longer works.
  ["staff-invites-accounts-375", "test-desk", "/futprep/staff/accounts", ".staff-invites"],
  ["staff-invites-team-375", "test-desk", "/futprep/staff/team", ".staff-invites"],
  ["staff-join-form-375", "anon", `/futprep/staff/join#${fixture.joinToken}`, ".staff-login-form", null, settled],
  // "?shot=expired" makes this a new page load: the same path with only a
  // new "#" would keep the form above on screen.
  ["staff-join-expired-375", "anon", "/futprep/staff/join?shot=expired#AAAAAAAAAAAAAAAAAAAAAAAA", ".staff-login-shell h1", null, settled],
  ["brief31-pay-estimate-375", "test-ceo", "/futprep/staff/pay", "#pay-pnl"],
  // Brief 31 (C): a coach's own inbox (Bex's request only) and the desk's
  // (all three), My days, private rates on the operating map, a coach's own
  // private-session pay line, and the place on the booking form.
  ["brief31-inbox-coach-375", "test-coach", "/futprep/staff/private-sessions", ".private-request-card"],
  ["brief31-inbox-desk-375", "test-desk", "/futprep/staff/private-sessions", ".private-request-card"],
  ["brief31-my-days-375", "test-coach", "/futprep/staff/my-days", ".my-days-card"],
  // Class feed (Nov 2026): a coach's posting screen, and the parents' page
  // (the TEST platform owner is the parent of one TEST child).
  ["class-feed-staff-375", "test-coach", "/futprep/staff/feed", ".class-feed-list"],
  ["class-feed-parent-375", "admin", "/futprep/feed", ".parent-feed-list"],
  ["brief31-ops-private-rates-375", "test-desk", "/futprep/staff/ops", "#ops-pay"],
  ["brief31-pay-private-375", "test-coach", "/futprep/staff/pay", "#pay-private"],
  ["brief31-book-place-375", "anon", "/futprep/book?coach=test-delete-coach-bex", ".private-session-two"],
  // The easy booking form (Bex, 11 Dec 2026): the calendar of open days,
  // a time picked, another child and the details opened, and sent.
  ["book-easy-390", "anon", "/futprep/book?coach=test-delete-coach-kai", ".slot-calendar"],
  ["book-easy-1440", "anon", "/futprep/book?coach=test-delete-coach-kai", null],
  ["book-easy-time-390", "anon", "/futprep/book?coach=test-delete-coach-kai", ".book-summary", null, pickTime],
  ["book-easy-more-390", "anon", "/futprep/book?coach=test-delete-coach-kai", ".book-extra", null, addChildAndDetails],
  ["book-easy-sent-390", "anon", "/futprep/book?coach=test-delete-coach-kai", ".book-next-step", null, sendBooking],
  ["book-easy-any-coach-390", "anon", "/futprep/book", ".private-session-two"],
  // The coaches page (Bex, 12 Dec 2026): each card's next open time and a
  // Book button to the same calendar form; no drawer of slots.
  ["coaches-cards-390", "anon", "/futprep/coaches", "#test-delete-coach-kai .coach-availability"],
  ["coaches-cards-1440", "anon", "/futprep/coaches", null],
  ["coaches-book-from-card-390", "anon", "/futprep/coaches", ".slot-calendar", "#test-delete-coach-kai .coach-book-actions a"],
  // Brief 31 (D): a child's Progress Passport opened on the roster, and the
  // family's lookup once it is shared.
  ["brief31-passport-roster-375", "test-coach", `/futprep/staff/coach?session=${fixture.sessionId}`, ".passport-body", ".passport-panel > summary"],
  ["brief31-passport-family-375", "anon", "/futprep/my/FP-TEST-0001", ".my-status-passport", null, async (page) => {
    await page.locator('input[type="date"]').fill("2022-03-01");
    await page.locator(".my-lookup-form button[type=submit]").click();
    await page.locator(".my-status-passport").waitFor({ timeout: 30_000 });
  }],
  // Brief 05: the growth report, with the CEO login.
  ["brief05-growth-report-375", "test-ceo", "/futprep/staff/growth", ".growth-panel"],
  // Brief 08: Admin -> Businesses (approve, send back, publish, claim link,
  // suspend) and People & access.
  ["brief08-admin-businesses-375", "admin", "/admin/businesses", ".admin-row-actions"],
  ["brief08-admin-people-375", "admin", "/admin/people", ".admin-table"],
  // Brief 19, part D: what each business's page is missing, in one table.
  ["brief19-d-admin-missing-375", "admin", "/admin/businesses", "#missing"],
  // Brief 08, build B: bookings across every business, one registration
  // with its health details hidden behind Reveal, payments month by month,
  // the leads board, and Content.
  ["brief08-admin-bookings-375", "admin", "/admin/bookings", ".admin-table"],
  ["brief08-admin-registration-reveal-375", "admin", `/admin/bookings/registrations/${fixture.registrationId}`, ".admin-reveal"],
  ["brief08-admin-payments-months-375", "admin", "/admin/payments/recorded?view=months", ".admin-table"],
  ["brief08-admin-leads-board-375", "admin", "/admin/leads?view=board", ".leads-board"],
  ["brief08-admin-content-375", "admin", "/admin/content", ".admin-content-form"],
  // Brief 08, build C: the Overview with its health tiles, the Messages
  // log, Health and Settings.
  ["brief08-admin-overview-375", "admin", "/admin", "#health"],
  ["brief08-admin-messages-375", "admin", "/admin/messages", ".admin-table"],
  ["brief08-admin-health-375", "admin", "/admin/health", ".admin-facts"],
  ["brief08-admin-settings-375", "admin", "/admin/settings", ".admin-table"],
  // Brief 09: Admin -> Billing, one draft invoice, and one account.
  ["brief09-admin-billing-375", "admin", "/admin/billing", ".billing-morning"],
  ["brief09-admin-invoice-375", "admin", `/admin/billing/invoices/${fixture.billingDraftId}`, ".billing-lines"],
  ["brief09-admin-billing-account-375", "admin", `/admin/billing/accounts/${fixture.billingOrgId}`, ".billing-form"],
  // Brief 14: Admin -> Leads with five TEST leads, and one lead's card.
  ["brief14-leads-table-375", "admin", "/admin/leads", ".leads-table"],
  ["brief14-lead-card-375", "admin", `/admin/leads/${fixture.leadId}`, ".lead-panel"],
  // Brief 10: a business's perk screen (reached by PortPass staff through the
  // platform door) and Admin -> Perks. The Member Pass and /perks are
  // switched off (lib/hiddenFeatures.ts), so they are not shot.
  ["brief10-business-perks-375", "admin", "/business/test-delete-photo-booth/perks", ".pass-check"],
  ["brief10-admin-perks-375", "admin", "/admin/perks", ".admin-table"],
  ["brief10-home-perks-row-375", "admin", "/", null],
  ["brief10-section-card-chip-375", "admin", "/entertainment", null],
  ["brief10-business-page-perk-375", "admin", "/entertainment/test-delete-photo-booth", null],
  // Brief 11: Admin -> Guides with the five drafts, a draft's editor, and
  // the site search.
  ["brief11-admin-guides-375", "admin", "/admin/guides", ".admin-table"],
  ["brief11-guide-editor-375", "admin", `/admin/guides/${fixture.guideId}`, ".guide-editor"],
  // Brief 18, part A: the homepage (open now, live sections, one "Coming
  // next" row), a section with nothing live yet, "Tell us what you need"
  // and /business.
  ["brief18-home-375", "admin", "/", ".home-coming-next"],
  ["brief18-section-soon-375", "admin", "/venues", ".soon-panel"],
  ["brief18-tell-us-375", "admin", "/tell-us", null],
  ["brief18-business-375", "admin", "/business", ".biz-shots"],
  // Brief 27 (B): the owner's dashboard, seen through the platform door
  // on the TEST business (money and attendance, both tables).
  ["brief27-dashboard-owner-375", "admin", "/business/test-delete-photo-booth", ".dash-tiles"],
  ["brief27-dashboard-all-months-375", "admin", "/business/test-delete-photo-booth?month=all&status=all", ".dash-table"],
  // Brief 18, part F: the header a visitor sees (Sign in · Sign up), the
  // sign-up doors, and My account.
  ["brief18-header-signed-out-375", "anon", "/", null],
  ["brief18-signup-375", "anon", "/signup?as=customer", ".auth-card"],
  ["brief18-account-375", "admin", "/account", null],
  ["parent-home-2-coming-up-375", "admin", "/account", ".account-week"],
  // Brief 18, part G: a lime brand colour with no photo and no WhatsApp
  // number (as Carv is): the brand header, navy on lime, the Enquire form.
  ["brief18-lime-preview-375", "admin", "/business/test-delete-lime-gym/preview", ".tpl-enquire"],
  // Bex via HQ, 11 Dec 2026: the one-liner under the name, the About
  // section from the description, and no "Open now" badge.
  ["template-about-hero-375", "admin", "/business/test-delete-lime-gym/preview", ".tpl-identity"],
  ["template-about-375", "admin", "/business/test-delete-lime-gym/preview", ".tpl-about"],
  ["template-about-1440", "admin", "/business/test-delete-lime-gym/preview", ".tpl-about"],
  // Brief 18, part D: registration for a TEST business in its own colour:
  // the class step with a children's and an adults' class, and an adult's
  // form (no child or health steps).
  ["brief18-register-themed-375", "anon", "/entertainment/test-delete-photo-booth/register", ".class-choice-grid"],
  ["brief18-register-adult-375", "anon", "/entertainment/test-delete-photo-booth/register?program=test-delete-adult-fitness", ".registration-progress"],
  // Brief 18, part C: the 30-second sign-up form, and
  // the sign-ups in Admin -> Leads and on the Overview.
  ["brief18-own-375", "anon", "/own", ".application-form"],
  ["brief18-join-event-375", "anon", "/join/school-fair-nov", null],
  ["brief18-leads-event-375", "admin", "/admin/leads?event=own2026", ".leads-events"],
  ["brief11-search-375", "admin", "/search?q=kids+football", ".search-results"],
  // Adon's fixes, PR 1 (8 Dec): the First Look form's Industry list, the
  // search page with nothing found, and plain words in business setup.
  ["fixes1-apply-industry-375", "anon", "/apply", ".application-form"],
  ["fixes1-search-none-375", "anon", "/search?q=zzzz", ".search-none"],
  ["fixes1-setup-what-you-sell-375", "admin", "/business/test-delete-photo-booth/settings?step=4", ".wiz-subform"],
  ["fixes1-dashboard-what-you-sell-375", "admin", "/business/test-delete-photo-booth", ".dash-tiles"],
  // PR 2: Browse by industry. Home, the menu (opened), the industries page,
  // an empty industry, and "wedding" in search; the menu at 1440px (the width comes from the name).
  // A 1440px shot of a page, not the menu: the Browse dropdown is closed
  // first (Esc, pointer off the header), so it never covers the page.
  ["fixes2-industries-390", "anon", "/industries", ".industry-list"],
  ["fixes2-browse-menu-390", "anon", "/", ".sheet", ".site-shell-browse-button"],
  ["fixes2-home-industries-390", "anon", "/", "#chooser"],
  ["fixes2-footer-390", "anon", "/", ".site-shell-footer"],
  ["fixes2-search-results-390", "anon", "/search?q=wedding", ".search-results"],
  ["fixes2-search-none-390", "anon", "/search?q=zzzz", ".search-none"],
  ["fixes2-industry-empty-390", "anon", "/industries/financial-services", ".category-notify"],
  ["fixes2-browse-menu-1440", "anon", "/", ".nav-panel", ".nav-trigger"],
  ["fixes2-home-industries-1440", "anon", "/", "#chooser", null, closeBrowseMenu],
  ["fixes2-footer-1440", "anon", "/", ".site-shell-footer", null, closeBrowseMenu],
  ["fixes2-search-results-1440", "anon", "/search?q=wedding", ".search-results", null, closeBrowseMenu],
  ["fixes2-search-none-1440", "anon", "/search?q=zzzz", ".search-none", null, closeBrowseMenu],
  ["fixes2-industry-empty-1440", "anon", "/industries/financial-services", ".category-notify", null, closeBrowseMenu],
  // Futprep's PortPass page matches /futprep/register (10 Dec 2026): the
  // term's prices, and the term in place of "Open now".
  ["futprep-live-page-375", "anon", "/sports-fitness/futprep-athletics", "#programmes"],
  ["futprep-live-page-1440", "anon", "/sports-fitness/futprep-athletics", "#programmes", null, closeBrowseMenu],
  // The photo strip under the coaches, from eight gallery photos (HQ, 12 Dec).
  ["futprep-matchday-strip-375", "anon", "/sports-fitness/futprep-athletics", ".fm-strip", null, checkStrip],
  ["futprep-matchday-strip-1440", "anon", "/sports-fitness/futprep-athletics", ".fm-strip", null, async (page) => { await closeBrowseMenu(page); await checkStrip(page); }],
  ["futprep-live-class-375", "anon", "/sports-fitness/futprep-athletics/lil-kickers", "#offerings"],
  ["futprep-live-card-375", "anon", "/sports-fitness", ".feature-card-grid"],
  ["futprep-live-register-375", "anon", "/futprep/register?program=lil-kickers", null],
  // A class paid by the month (10 Dec 2026, Tyra's Tutoring's pattern): the TEST tutor's page and register form.
  ["tutor-month-page-375", "anon", "/education/test-delete-tutoring", "#offerings"],
  ["tutor-month-page-1440", "anon", "/education/test-delete-tutoring", "#offerings", null, closeBrowseMenu],
  ["tutor-month-register-375", "anon", "/education/test-delete-tutoring/register?program=test-delete-exam-maths", null],
  ["tutor-month-register-1440", "anon", "/education/test-delete-tutoring/register?program=test-delete-exam-maths", null, null, closeBrowseMenu],
  // Look B "Matchday" (10 Dec 2026): a waitlist card opened, and the desk's waitlist.
  // A waitlist card with its days, time and place switched on (0026), and
  // the head coach's confirmed title in the coaches section.
  ["futprep-matchday-schedule-375", "anon", "/sports-fitness/futprep-athletics", ".fm-coming-when"],
  ["futprep-matchday-coaches-375", "anon", "/sports-fitness/futprep-athletics", ".fm-dark"],
  ["futprep-matchday-coaches-1440", "anon", "/sports-fitness/futprep-athletics", ".fm-dark", null, closeBrowseMenu],
  ["futprep-matchday-waitlist-375", "anon", "/sports-fitness/futprep-athletics", ".fm-coming", null, async (page) => { await page.locator(".fm-coming .fm-btn").first().click(); await page.locator(".fm-waitlist select").first().waitFor(); }],
  // The polish (HQ for Bex, 12 Dec): classes youngest first with private
  // sessions last, one "Coming in" block with one waitlist form, the
  // coaches as stored with the first coach's whole bio, phone text sizes.
  ["futprep-polish-programmes-375", "anon", "/sports-fitness/futprep-athletics", "#programmes"],
  ["futprep-polish-programmes-1440", "anon", "/sports-fitness/futprep-athletics", "#programmes", null, closeBrowseMenu],
  ["futprep-polish-coming-375", "anon", "/sports-fitness/futprep-athletics", ".fm-coming"],
  ["futprep-polish-coming-1440", "anon", "/sports-fitness/futprep-athletics", ".fm-coming", null, closeBrowseMenu],
  ["futprep-polish-coaches-375", "anon", "/sports-fitness/futprep-athletics", ".fm-dark"],
  ["futprep-polish-coaches-1440", "anon", "/sports-fitness/futprep-athletics", ".fm-dark", null, closeBrowseMenu],
  // Futprep's name on the first screen, and the register button above the
  // fold (HQ for Bex, 11 Dec 2026): the whole first screen.
  ["futprep-first-screen-375", "anon", "/sports-fitness/futprep-athletics", null],
  ["futprep-first-screen-1440", "anon", "/sports-fitness/futprep-athletics", null, null, closeBrowseMenu],
  // The home page's first move (11 Dec 2026): "Explore live listings", the
  // Live now row under the search, and "Coming soon" on the industries.
  ["home-first-move-hero-375", "anon", "/", ".fd"],
  ["home-first-move-hero-1440", "anon", "/", ".fd", null, closeBrowseMenu],
  ["home-first-move-industries-375", "anon", "/", "#chooser"],
  ["home-first-move-industries-1440", "anon", "/", "#chooser", null, closeBrowseMenu],
  ["futprep-staff-waitlist-375", "test-desk", "/futprep/staff/programs", "#programme-waitlist-title"],
  // Brief 18, part B: the demo business. Its front door, then every screen
  // a visitor reaches with a demo session (example data only).
  ["brief18-demo-375", "anon", "/demo", ".demo-start"],
  ["brief18-demo-home-375", "demo", "/demo/home", ".biz-home-grid"],
  ["brief18-demo-booking-375", "demo", "/demo/booking", "#offerings"],
  ["brief18-demo-registrations-375", "demo", "/demo/registrations", "#reg-people"],
  ["brief18-demo-registration-375", "demo", "/demo/registrations", ".account-details", "#reg-people + .reg-list a"],
  ["brief18-demo-payments-375", "demo", "/demo/payments?filter=all", ".preq-list"],
  ["brief18-demo-request-375", "demo", "/demo/payments?filter=overdue", "#preq-send", "a.preq-row"],
  ["brief18-demo-chase-375", "demo", "/demo/payments/chase", ".preq-chase"],
  ["brief18-demo-attendance-375", "demo", "/demo/attendance", ".reg-list"],
  ["brief18-demo-register-375", "demo", "/demo/attendance", ".att-register", ".reg-list a"],
  ["brief18-demo-growth-375", "demo", "/demo/growth", ".growth-panel"],
  // A real (TEST) business's own attendance register.
  ["brief18-business-attendance-375", "admin", "/business/test-delete-photo-booth/attendance", null],
  // Rule 3 (Ponytail audit, 11 Oct): the registration desk's cards carry no
  // emergency contact (finding 4), and a business's registration record
  // keeps the parent's note behind the medical permission (finding 3).
  ["rule3-desk-list-375", "test-ceo", "/futprep/staff/admin", ".staff-registration-card"],
  ["rule3-desk-list-1440", "test-ceo@1440", "/futprep/staff/admin", ".staff-registration-card"],
  ["rule3-business-registration-375", "admin", `/business/test-delete-photo-booth/registrations/${fixture.businessRegistrationId}`, ".account-details"],
  // My times (private sessions PR 1, 16 Dec 2026): the chips and the live
  // count, then the coach's times with one blocked.
  // Last: adding times gives TEST Coach Bex open times, which would change
  // the earlier shots of Bex's booking form (suggest-a-time, the place).
  ["my-times-pick-390", "test-coach", "/futprep/staff/my-times", ".my-times-count", null, pickOpenTimes],
  ["my-times-added-390", "test-coach", "/futprep/staff/my-times", ".my-times-list", null, addAndBlockOpenTime],
  ["my-times-1440", "test-coach", "/futprep/staff/my-times", null, null, pickOpenTimes],
];

// RFC 6238: the six-digit code an authenticator app would show right now.
function totp(base32Secret, now = Date.now()) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of base32Secret.replace(/=+$/, "").toUpperCase()) {
    const value = alphabet.indexOf(char);
    if (value >= 0) bits += value.toString(2).padStart(5, "0");
  }
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 1000 / 30)));
  const digest = createHmac("sha1", key).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const code = (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(code).padStart(6, "0");
}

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

async function adminSignIn(page) {
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);
  const { data, error } = await supabase.auth.admin.generateLink({ type: "magiclink", email: fixture.adminEmail });
  if (error || !data?.properties?.email_otp) throw new Error(`Could not issue a sign-in code: ${error?.message ?? "no code"}`);

  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  const verified = await post(page, "/api/auth/verify", { email: fixture.adminEmail, token: data.properties.email_otp });
  if (verified.status !== 200) throw new Error(`Admin sign-in returned ${verified.status}`);

  const enrolled = await post(page, "/api/admin/mfa/enroll", {});
  if (enrolled.status !== 200 || !enrolled.data.secret) throw new Error(`Two-step enrolment returned ${enrolled.status}`);
  const stepUp = await post(page, "/api/admin/mfa/verify", { factorId: enrolled.data.factorId, code: totp(enrolled.data.secret) });
  if (stepUp.status !== 200) throw new Error(`Two-step verification returned ${stepUp.status}`);
}

// One tap on /demo: the demo session a visitor gets.
async function demoStart(page) {
  await page.goto(`${BASE}/demo`, { waitUntil: "networkidle" });
  await Promise.all([page.waitForURL("**/demo/home", { timeout: 60_000 }), page.locator(".demo-start button").click()]);
}

const browser = await chromium.launch();
// One signed-in browser context per account, reused for all its shots: an
// authenticator code can't be used twice, so the admin signs in once.
const contexts = new Map();
const reports = new Map();
async function pageFor(account) {
  if (!contexts.has(account)) {
    const wide = account.endsWith("@1440");
    const who = account.replace(/@1440$/, "");
    const context = await browser.newContext(wide ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    // What keeps a page from settling: every request this browser makes
    // (the page's and the service worker's) is timed, and the ones that
    // took seconds, failed or never finished are named after a slow shot.
    const open = new Map();
    const slow = [];
    const where = (request) => `${request.method()} ${new URL(request.url()).pathname}${request.serviceWorker() ? " (service worker)" : ""}`;
    context.on("request", (request) => open.set(request, Date.now()));
    const closed = (how) => (request) => {
      const ms = Date.now() - (open.get(request) ?? Date.now());
      open.delete(request);
      if (ms > 3000) slow.push(`${how} after ${ms} ms: ${where(request)}`);
    };
    context.on("requestfinished", closed("finished"));
    context.on("requestfailed", closed("failed"));
    reports.set(account, () => {
      const lines = [...slow.splice(0), ...[...open.entries()].filter(([, at]) => Date.now() - at > 3000).map(([request, at]) => `still open after ${Date.now() - at} ms: ${where(request)}`)];
      return lines;
    });
    // "anon" is a visitor who hasn't signed in.
    if (who === "admin") await adminSignIn(page);
    else if (who === "demo") await demoStart(page);
    else if (who !== "anon") await staffSignIn(page, who);
    contexts.set(account, { context, page });
  }
  return contexts.get(account).page;
}

// One slow or broken page must not lose every shot after it: a failed shot
// is reported, the rest are still taken, and the job fails at the end.
const failed = [];
try {
  // The product shots on /business (brief 18, A7) come from the demo
  // business: its requests list, a customer's page with money owing, and
  // one that is paid. The links are read from the demo's own rows.
  await pageFor("demo");
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);
  const { data: demoOrg } = await supabase.from("organizations").select("id").eq("is_demo", true).maybeSingle();
  const { data: demoRequests } = demoOrg ? await supabase.from("payment_requests").select("reference_code,public_token").eq("organization_id", demoOrg.id).in("reference_code", ["HKC-0013", "HKC-0001"]) : { data: [] };
  const payPath = (reference) => `/pay/${(demoRequests ?? []).find((r) => r.reference_code === reference)?.public_token ?? "missing"}`;
  SHOTS.push(
    ["product-shot-requests", "demo", "/demo/payments?filter=all", ".preq-list"],
    ["product-shot-pay", "anon", payPath("HKC-0013"), ".paypage-demo"],
    ["product-shot-paid", "anon", payPath("HKC-0001"), ".paypage-demo"],
  );

  // Brief 27 (C): the classic Saturday registration, step by step, and the
  // three-tap form that replaces it. The seeded Lil Kickers class is open
  // on the throwaway stack; the Done shot registers a TEST child there.
  const classicPath = "/futprep/register?flow=classic&program=lil-kickers";
  SHOTS.push(
    ["brief27-before-1-parent-375", "anon", classicPath, ".registration-form"],
    ["brief27-before-2-child-375", "anon", classicPath, ".registration-form", null, classicTo(2)],
    ["brief27-before-3-health-375", "anon", classicPath, ".registration-form", null, classicTo(3)],
    ["brief27-before-4-class-payment-375", "anon", classicPath, ".registration-form", null, classicTo(4)],
    ["brief27-before-5-consent-375", "anon", classicPath, ".registration-form", null, classicTo(5)],
    ["brief27-after-1-pick-375", "anon", "/futprep/register", ".tap-cards"],
    ["brief27-after-2-who-375", "anon", "/futprep/register", ".tap-form", null, quickWho],
    ["brief27-after-3-done-375", "anon", "/futprep/register", ".tap-done", null, quickDone],
    ["parent-home-1-done-email-375", "anon", "/futprep/register", ".tap-account", null, quickDoneWithEmail],
    ["brief27-after-book-private-375", "anon", "/futprep/book?coach=test-delete-coach-bex", ".tap-step"],
    // Brief 27 (D): Flamingo Night on the Futprep pages the brief names.
    // The throwaway stack has no published Futprep listing, so the home and
    // class pages are shot on production after the merge instead.
    ["brief27-palette-coaches-375", "anon", "/futprep/coaches", ".futprep-team-note"],
    ["brief27-palette-camps-375", "anon", "/futprep/camps", ".camps-empty"],
    ["brief27-palette-staff-login-375", "anon", "/futprep/staff/login", ".staff-login-page"],
  );
  // Look B "Matchday" on Futprep's own pages (Bex, 12 Dec 2026): each at
  // phone and desk width, on TEST data. The return-link page needs a live
  // link, so it isn't shot here; it is the same form as the classic one.
  for (const width of ["375", "1440"]) SHOTS.push(
    [`look-b-register-pick-${width}`, "anon", "/futprep/register", ".tap-cards"],
    [`look-b-register-who-${width}`, "anon", "/futprep/register", ".tap-form", null, quickWho],
    [`look-b-register-done-${width}`, "anon", "/futprep/register", ".tap-done", null, (page) => quickDone(page, `TEST Child Look B ${width} (delete)`)],
    [`look-b-register-classic-${width}`, "anon", classicPath, ".registration-form"],
    [`look-b-book-${width}`, "anon", "/futprep/book?coach=test-delete-coach-bex", ".tap-step"],
    [`look-b-coaches-${width}`, "anon", "/futprep/coaches", ".futprep-team-note"],
    [`look-b-camps-${width}`, "anon", "/futprep/camps", ".camps-empty"],
    [`look-b-status-${width}`, "anon", "/futprep/my", ".my-status-page"],
  );

  // The Owners page (16 Dec 2026, HQ for Bex): read-only, for the CEO and
  // the desk (admin). Taken last, after a TEST private session is accepted
  // for today, so "This week" shows a class day and a private session. No
  // earlier shot sees that row.
  const { data: ownersField } = await supabase.from("programs").select("location_id").eq("slug", "test-delete-kickers").maybeSingle();
  const acceptTodaysPrivate = async (page) => {
    const { data: have } = await supabase.from("private_session_requests").select("id").eq("reference_code", "FP-S-TEST5").maybeSingle();
    if (!have) {
      const { data: org } = await supabase.from("organizations").select("id").eq("slug", "futprep").single();
      const { data: bex } = await supabase.from("coach_profiles").select("id").eq("slug", "test-delete-coach-bex").single();
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Nassau" });
      const { error } = await supabase.from("private_session_requests").insert({
        reference_code: "FP-S-TEST5", organization_id: org.id, preferred_coach_id: bex.id, assigned_coach_id: bex.id, request_type: "private_lesson",
        parent_name: "TEST — delete Parent 5", parent_email: "test-delete-private-5@test.portpass.local", parent_phone: "242-555-0115",
        child_name: "TEST — delete Child 5", child_age: 8, requested_date: today, requested_start_time: "4:00 PM", duration_minutes: 60,
        location_preference: "", location_id: ownersField?.location_id ?? null, session_goal: "TEST first touch", notes: "", status: "accepted",
        time_to_confirm: false, price_cents: 8000, accepted_at: new Date().toISOString(),
      });
      if (error) throw new Error(`Could not add the TEST private session for the Owners shots: ${error.message}`);
    }
    // Late in the run the network can take 30 s or more to go quiet, so the
    // reload waits for the server-rendered page itself; the shot loop then
    // waits for the focus element.
    await page.goto(page.url(), { waitUntil: "domcontentloaded", timeout: 60_000 });
  };
  SHOTS.push(
    ["owners-ceo-375", "test-ceo", "/futprep/staff/owners", ".owners-week", null, acceptTodaysPrivate],
    ["owners-desk-375", "test-desk", "/futprep/staff/owners", ".owners-owes", null, acceptTodaysPrivate],
    ["owners-place-375", "test-ceo", `/futprep/staff/owners?place=${ownersField?.location_id ?? 0}`, ".owners-places", null, acceptTodaysPrivate],
    ["owners-ceo-1440", "test-ceo", "/futprep/staff/owners", ".owners-week", null, acceptTodaysPrivate],
  );

  // Staff passwords (28 Dec 2026, Bex via HQ): sign in, change password and
  // the first (CEO) login, filled with a made-up TEST phrase in masked
  // fields and never submitted. The first-login shots come last: they take
  // the password off every TEST Futprep login on this throwaway stack so
  // the setup form shows, and nothing runs after them.
  const TEST_PASSWORD = "test harbour 2027";
  const fillSignIn = async (page) => {
    await page.locator('.staff-login-form input[autocomplete="username"]').fill("test-coach");
    await page.locator('.staff-login-form input[type="password"]').fill(TEST_PASSWORD);
  };
  const fillChange = async (page) => {
    const fields = page.locator('.change-pin-form input[type="password"]');
    await fields.nth(0).fill("TEST-old-pin");
    await fields.nth(1).fill(TEST_PASSWORD);
    await fields.nth(2).fill(TEST_PASSWORD);
  };
  const fillFirstLogin = async (page) => {
    // Futprep's staff live under organisation 1, as app/futprep/staff-auth.ts
    // and the fixture read it (not whatever the "futprep" slug finds).
    const { error } = await supabase.from("staff_members").update({ pin_hash: null }).eq("organization_id", 1).not("pin_hash", "is", null);
    if (error) throw new Error(`Could not clear the TEST logins for the first-login shot: ${error.message}`);
    const { count } = await supabase.from("staff_members").select("id", { count: "exact", head: true }).eq("organization_id", 1).not("account_key", "is", null).not("pin_hash", "is", null);
    if (count) throw new Error(`${count} TEST login(s) still have a password after clearing`);
    // The CEO setup form shows only once no login is left; say where the
    // page went if it isn't there (a 404, a sign-in or verify page). The
    // second width's pass may already be on the form, so skip the reload
    // then; otherwise wait for the HTML only (networkidle hung on slow
    // "GET /" requests) and let the heading wait do the rest.
    const heading = page.getByRole("heading", { name: "Create the CEO account." });
    if (!(await heading.isVisible().catch(() => false))) {
      await page.goto(`${BASE}/futprep/staff/login`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    }
    if (!(await heading.waitFor({ timeout: 60_000 }).then(() => true, () => false))) {
      throw new Error(`First-login form not shown: ${page.url()} · "${((await page.locator("h1").first().textContent({ timeout: 2_000 }).catch(() => "")) ?? "").trim()}"`);
    }
    const form = page.locator(".staff-login-form");
    await form.locator("input").nth(0).fill("TEST — delete CEO");
    await form.locator('input[autocomplete="username"]').fill("test-delete-ceo");
    await form.locator('input[type="password"]').nth(0).fill(TEST_PASSWORD);
    await form.locator('input[type="password"]').nth(1).fill(TEST_PASSWORD);
  };
  SHOTS.push(
    ["staff-password-signin-375", "anon", "/futprep/staff/login", ".staff-login-form", null, fillSignIn],
    ["staff-password-signin-1440", "anon", "/futprep/staff/login", ".staff-login-form", null, fillSignIn],
    ["staff-password-change-375", "test-coach", "/futprep/staff/change-pin", ".change-pin-form", null, fillChange],
    ["staff-password-change-1440", "test-coach", "/futprep/staff/change-pin", ".change-pin-form", null, fillChange],
    ["staff-password-first-login-375", "admin", "/futprep/staff/login", ".staff-login-form", null, fillFirstLogin],
    ["staff-password-first-login-1440", "admin", "/futprep/staff/login", ".staff-login-form", null, fillFirstLogin],
  );

  for (const [name, account, path, focus, press, act] of SHOTS) {
    const started = Date.now();
    let loaded = started;
    try {
      const page = await pageFor(account);
      // Phone width unless the name says desk width (brief 31: "-1440"),
      // or 390px for Adon's look reviews ("-390", 8 Dec 2026).
      await page.setViewportSize(name.endsWith("-1440") ? { width: 1440, height: 900 } : name.endsWith("-390") ? { width: 390, height: 844 } : { width: 375, height: 812 });
      await page.goto(`${BASE}${path}`, { waitUntil: "networkidle", timeout: 60_000 });
      if (press) {
        await page.locator(press).first().click();
        await page.waitForLoadState("networkidle", { timeout: 60_000 });
        if (focus) await page.locator(focus).first().waitFor({ timeout: 30_000 });
      }
      if (act) {
        await act(page);
        if (focus) await page.locator(focus).first().waitFor({ timeout: 30_000 });
      }
      loaded = Date.now();
      await page.screenshot({ path: `screenshots/${name}.png`, fullPage: true });
      if (focus) {
        const element = page.locator(focus).first();
        await element.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `screenshots/${name}-viewport.png` });
      }
      console.log(`captured ${name} (loaded in ${loaded - started} ms, shot in ${Date.now() - loaded} ms)`);
      const report = reports.get(account)?.() ?? [];
      if (loaded - started > 10_000) for (const line of report) console.log(`  ${line}`);
    } catch (error) {
      failed.push(name);
      console.error(`FAILED ${name} after ${Date.now() - started} ms: ${error instanceof Error ? error.message.split("\n")[0] : error}`);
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
