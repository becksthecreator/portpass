// Normal sign-in (#311), played end to end at phone width against
// `next start` on localhost and a throwaway local Supabase stack whose
// emails go to its mail catcher (Mailpit), never to a real inbox. The
// local stack uses the production templates (supabase/templates), so the
// links follow the same /confirm?token_hash=... path.
//
// A: a new email signs up, the "Confirm signup" email arrives, its link
//    leads to "Choose a password", and a password lands them on /welcome.
// B: they sign out; a wrong password shows a plain error; the right one
//    signs them in.
// C: an account made before passwords existed (no password) uses "Forgot
//    password?", the reset email's link, a new password, and signs in.
//    The "Password changed" email arrives.
//
// Every step is photographed at 375px into ./screenshots, the emails too.
// Both TEST accounts are deleted at the end.
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { assertLocalSupabase } from "../../lib/localStackOnly.mjs";
import { chromium } from "playwright";

const BASE = process.env.SCREENSHOT_BASE_URL ?? "http://localhost:3000";
const MAIL = process.env.LOCAL_MAIL_URL ?? "http://127.0.0.1:54324";
assertLocalSupabase();
const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);
mkdirSync("screenshots", { recursive: true });

const TAG = randomBytes(4).toString("hex");
const NEW_EMAIL = `test-delete-password-new-${TAG}@test.portpass.local`;
const OLD_EMAIL = `test-delete-password-old-${TAG}@test.portpass.local`;
// Throwaway passwords for throwaway accounts on a throwaway stack.
const FIRST_PASSWORD = `Harbour-Lights-${TAG}`;
const RESET_PASSWORD = `Coral-Reef-Tide-${TAG}`;
const PHONE = { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

const results = [];
let failed = false;
let shot = 0;

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

async function step(part, name, run) {
  const started = Date.now();
  try {
    const note = (await run()) ?? "";
    results.push({ part, name, ok: true, ms: Date.now() - started, note });
    console.log(`ok   ${part} ${name} (${Date.now() - started} ms)${note ? ` — ${note}` : ""}`);
  } catch (error) {
    failed = true;
    results.push({ part, name, ok: false, ms: Date.now() - started, note: String(error.message).split("\n")[0].slice(0, 300) });
    console.error(`FAIL ${part} ${name} (${Date.now() - started} ms): ${error.message}`);
  }
}

async function photo(page, name) {
  shot += 1;
  const file = `screenshots/password-${String(shot).padStart(2, "0")}-${name}-375.png`;
  await page.screenshot({ path: file, fullPage: true }).catch(() => undefined);
  return file;
}

async function heading(page) {
  return ((await page.locator("h1").first().textContent({ timeout: 15_000 })) ?? "").trim();
}

async function expectHeading(page, text) {
  await page.locator("h1", { hasText: text }).first().waitFor({ timeout: 20_000 }).catch(() => undefined);
  const seen = await heading(page);
  expect(seen.includes(text), `Expected the heading "${text}", saw "${seen}" at ${page.url()}`);
}

// The newest email to this address whose subject matches, from the local
// mail catcher. Waits up to 20 s for it to arrive.
async function email(to, subject) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const list = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json().catch(() => null);
    const message = (list?.messages ?? []).find((m) => subject.test(m.Subject ?? ""));
    if (message) return (await fetch(`${MAIL}/api/v1/message/${message.ID}`)).json();
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`No email matching ${subject} arrived for ${to}`);
}

async function emailCount(to, subject) {
  const list = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json().catch(() => null);
  return (list?.messages ?? []).filter((m) => subject.test(m.Subject ?? "")).length;
}

async function photoEmail(context, message, name) {
  const page = await context.newPage();
  await page.setContent(`<meta name="viewport" content="width=device-width"><p style="font:13px sans-serif;color:#555">To: ${message.To?.map((t) => t.Address).join(", ")}<br>Subject: ${message.Subject}</p><hr>${message.HTML ?? `<pre>${message.Text ?? ""}</pre>`}`);
  const file = await photo(page, name);
  await page.close();
  return file;
}

function linkIn(message, type) {
  const hrefs = [...(message.HTML ?? "").matchAll(/href="([^"]+)"/g)].map((m) => m[1].replaceAll("&amp;", "&"));
  const link = hrefs.find((href) => href.includes("/confirm?token_hash=") && href.includes(`type=${type}`));
  expect(link, `The email has no /confirm?token_hash=…&type=${type} link (links: ${hrefs.join(" ") || "none"})`);
  const url = new URL(link);
  expect(url.origin === new URL(BASE).origin, `The link goes to ${url.origin}, not the app under test (${new URL(BASE).origin})`);
  return link;
}

async function signOut(page) {
  const status = await page.evaluate(async () => (await fetch("/api/auth/signout", { method: "POST" })).status);
  expect(status === 200, `Signing out answered ${status}`);
}

async function signIn(page, address, password) {
  await page.goto(`${BASE}/login`, { waitUntil: "load" });
  await expectHeading(page, "Sign in to PortPass.");
  const form = page.locator(".auth-card form");
  await form.getByLabel("Email").fill(address);
  await page.locator("#auth-password").fill(password);
  await form.getByRole("button", { name: /^Sign in/ }).click();
}

const browser = await chromium.launch();
const state = {};
try {
  // A. Sign up with a new email.
  const newUser = await browser.newContext(PHONE);
  const page = await newUser.newPage();

  await step("A", "/signup shows the password sign-up form", async () => {
    await page.goto(`${BASE}/signup`, { waitUntil: "load" });
    await expectHeading(page, "Create your account.");
    await photo(page, "signup");
  });

  await step("A", "Create account asks them to confirm their email", async () => {
    await page.getByLabel("Your name").fill("TEST Password Person");
    await page.locator(".auth-card form").getByLabel("Email").fill(NEW_EMAIL);
    await page.getByRole("button", { name: /^Create account/ }).click();
    await expectHeading(page, "Confirm your email.");
    await photo(page, "check-email");
  });

  await step("A", "The Confirm signup email arrives with a /confirm link", async () => {
    const message = await email(NEW_EMAIL, /Confirm your PortPass account/);
    state.confirmLink = linkIn(message, "email");
    await photoEmail(newUser, message, "email-confirm-signup");
    return `subject "${message.Subject}"`;
  });

  await step("A", "The link opens Continue, then Choose a password", async () => {
    await page.goto(state.confirmLink, { waitUntil: "load" });
    await expectHeading(page, "Confirm it’s you.");
    await photo(page, "confirm");
    await page.getByRole("button", { name: /^Continue/ }).click();
    await page.waitForURL(/\/reset-password\?new=1/, { timeout: 20_000 });
    await expectHeading(page, "Choose a password for your account.");
    expect((await page.locator("#current-password").count()) === 0, "A fresh confirmation should not ask for a current password");
    await photo(page, "choose-password");
  });

  await step("A", "A short password is refused in plain words", async () => {
    await page.locator("#new-password").fill("short1");
    await page.getByRole("button", { name: /^Save and continue/ }).click();
    await page.waitForTimeout(500);
    expect(new URL(page.url()).pathname === "/reset-password", "A 6-character password should not be saved");
    await photo(page, "choose-password-too-short");
  });

  await step("A", "A 10+ character password lands on /welcome", async () => {
    await page.locator("#new-password").fill(FIRST_PASSWORD);
    await page.getByRole("button", { name: /^Save and continue/ }).click();
    await page.waitForURL((url) => url.pathname === "/welcome", { timeout: 20_000 });
    await expectHeading(page, "Welcome. Which one are you?");
    await photo(page, "welcome");
  });

  // B. Sign out, then sign in with the password.
  await step("B", "Sign out", async () => {
    await signOut(page);
    await page.goto(`${BASE}/login`, { waitUntil: "load" });
    await expectHeading(page, "Sign in to PortPass.");
    await photo(page, "signed-out");
  });

  await step("B", "A wrong password shows a plain error", async () => {
    await signIn(page, NEW_EMAIL, `Wrong-Password-${TAG}`);
    const alert = page.locator(".auth-card .form-error, .auth-card [role=alert]").first();
    await alert.waitFor({ timeout: 15_000 });
    const text = ((await alert.textContent()) ?? "").replace(/\s+/g, " ").trim();
    expect(new URL(page.url()).pathname === "/login", `A wrong password left /login for ${page.url()}`);
    expect(!/invalid login credentials|AuthApiError|status \d{3}/i.test(text), `The error shows the provider's words: "${text}"`);
    await photo(page, "wrong-password");
    return `"${text}"`;
  });

  await step("B", "The right password signs in", async () => {
    await page.locator("#auth-password").fill(FIRST_PASSWORD);
    await page.locator(".auth-card form").getByRole("button", { name: /^Sign in/ }).click();
    await page.waitForURL((url) => url.pathname !== "/login", { timeout: 20_000 });
    await page.waitForLoadState("load");
    await photo(page, "signed-in");
    return `landed on ${new URL(page.url()).pathname}`;
  });
  await newUser.close();

  // C. An account from before passwords (no password) resets one.
  await step("C", "A TEST account with no password exists", async () => {
    const { data, error } = await admin.auth.admin.createUser({ email: OLD_EMAIL, email_confirm: true, user_metadata: { full_name: "TEST Existing Person" } });
    expect(!error, `Could not make the TEST account: ${error?.message}`);
    state.oldId = data.user.id;
  });

  const oldUser = await browser.newContext(PHONE);
  const oldPage = await oldUser.newPage();

  await step("C", "Without a password, signing in shows a plain error", async () => {
    await signIn(oldPage, OLD_EMAIL, `A-Guess-${TAG}`);
    const alert = oldPage.locator(".auth-card .form-error, .auth-card [role=alert]").first();
    await alert.waitFor({ timeout: 15_000 });
    await photo(oldPage, "existing-no-password");
    return `"${((await alert.textContent()) ?? "").replace(/\s+/g, " ").trim()}"`;
  });

  await step("C", "Forgot password sends a reset link", async () => {
    await oldPage.locator(".auth-label-row").getByRole("button", { name: "Forgot password?" }).click();
    await expectHeading(oldPage, "Reset your password.");
    await oldPage.locator(".auth-card form").getByLabel("Email").fill(OLD_EMAIL);
    await photo(oldPage, "forgot");
    await oldPage.getByRole("button", { name: /^Send reset link/ }).click();
    await expectHeading(oldPage, "Check your email for a reset link.");
    await photo(oldPage, "forgot-sent");
  });

  await step("C", "The reset email arrives with a /confirm link", async () => {
    const message = await email(OLD_EMAIL, /Reset your PortPass password/);
    state.resetLink = linkIn(message, "recovery");
    await photoEmail(oldUser, message, "email-reset");
    return `subject "${message.Subject}"`;
  });

  await step("C", "The link opens Continue, then Choose a new password", async () => {
    await oldPage.goto(state.resetLink, { waitUntil: "load" });
    await expectHeading(oldPage, "Reset your password.");
    await photo(oldPage, "confirm-reset");
    await oldPage.getByRole("button", { name: /^Continue/ }).click();
    await oldPage.waitForURL((url) => url.pathname === "/reset-password", { timeout: 20_000 });
    await expectHeading(oldPage, "Choose a new password.");
    await photo(oldPage, "new-password");
  });

  await step("C", "The new password is saved", async () => {
    await oldPage.locator("#new-password").fill(RESET_PASSWORD);
    await oldPage.getByRole("button", { name: /^Save and continue/ }).click();
    await oldPage.waitForURL((url) => url.pathname !== "/reset-password", { timeout: 20_000 });
    await oldPage.waitForLoadState("load");
    await photo(oldPage, "new-password-saved");
    return `landed on ${new URL(oldPage.url()).pathname}`;
  });

  await step("C", "The \"Password changed\" email is sent", async () => {
    const message = await email(OLD_EMAIL, /password was changed/i);
    await photoEmail(oldUser, message, "email-password-changed");
    const forNew = await emailCount(NEW_EMAIL, /password was changed/i);
    return `subject "${message.Subject}"; the new account got ${forNew} for choosing its first password`;
  });

  await step("C", "Sign out, then sign in with the new password", async () => {
    await signOut(oldPage);
    await signIn(oldPage, OLD_EMAIL, RESET_PASSWORD);
    await oldPage.waitForURL((url) => url.pathname !== "/login", { timeout: 20_000 });
    await oldPage.waitForLoadState("load");
    await photo(oldPage, "existing-signed-in");
    return `landed on ${new URL(oldPage.url()).pathname}`;
  });
  await oldUser.close();
} finally {
  await browser.close();
  // Delete both TEST accounts.
  await step("Z", "Delete the TEST accounts", async () => {
    const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
    const mine = (data?.users ?? []).filter((user) => [NEW_EMAIL, OLD_EMAIL].includes(user.email));
    for (const user of mine) {
      const { error } = await admin.auth.admin.deleteUser(user.id);
      expect(!error, `Could not delete ${user.email}: ${error?.message}`);
    }
    return `${mine.length} deleted`;
  });
}

const table = ["| Part | Step | Result | Time |", "|---|---|---|---|", ...results.map((r) => `| ${r.part} | ${r.name} | ${r.ok ? "pass" : "FAIL"}${r.note ? `: ${r.note.replaceAll("|", "/")}` : ""} | ${(r.ms / 1000).toFixed(1)} s |`)].join("\n");
writeFileSync("password-signin-result.md", `## Normal sign-in end to end (TEST data, local stack)\n\n${table}\n`);
console.log(`\n${failed ? "FAILED" : "All steps passed"}: ${results.filter((r) => r.ok).length}/${results.length}`);
process.exit(failed ? 1 : 0);
