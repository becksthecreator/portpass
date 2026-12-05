import { randomInt } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Offers and news consent (Dec 2026) against the local Supabase stack with
// every migration applied. TEST addresses and TEST numbers (242-555-01xx)
// only; every row is deleted after. Nothing is sent: @test.portpass.local
// is never emailed (lib/email.ts).
const signedIn = vi.hoisted(() => ({ session: null as null | { userId: string; email: string; profile: { phoneE164: string | null } } }));
vi.mock("@/lib/auth/guards", async (original) => ({
  ...(await original<typeof import("@/lib/auth/guards")>()),
  requireSignedInApi: async () => (signedIn.session ? { ok: true, session: signedIn.session } : { ok: false, response: new Response(JSON.stringify({ error: "Sign in." }), { status: 401 }) }),
}));
vi.mock("@/lib/auth/admin", () => ({ requireAdminApi: async () => ({ ok: true, session: { userId: "test-founder", platformRole: "platform_owner" } }) }));
const audit = vi.hoisted(() => ({ calls: [] as unknown[] }));
vi.mock("@/db/audit", () => ({ logAudit: async (entry: unknown) => void audit.calls.push(entry) }));

import { findPromotionContact, listEmailOptIns, recordPromotionChoice, saveFormPromotions, unsubscribeByToken } from "./promotions";
import { sendPromotionEmail } from "@/lib/promotionEmail";
import { PATCH as savePreferences } from "@/app/api/account/contact-preferences/route";
import { POST as unsubscribe } from "@/app/api/promotions/unsubscribe/route";
import { GET as exportOptIns } from "@/app/api/admin/promotions/export/route";

const url = process.env.SUPABASE_URL!;
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
const publishable = process.env.SUPABASE_PUBLISHABLE_KEY;
const TAG = crypto.randomUUID().slice(0, 8);
const mail = (who: string) => `test-delete-promo-${who}-${TAG}@test.portpass.local`;
const PHONE = `+124255501${randomInt(60, 70)}`;

async function cleanUp() {
  await admin.from("promotion_contacts").delete().like("email", `test-delete-promo-%-${TAG}@test.portpass.local`);
}

beforeAll(cleanUp);
afterAll(cleanUp);

describe("recording a choice", () => {
  it("stores nothing for someone who only says no", async () => {
    await saveFormPromotions({ email: mail("never"), phoneE164: PHONE, choice: { email: false, text: false }, source: "booking" });
    await recordPromotionChoice({ email: mail("never"), choice: { email: false, text: false }, source: "booking", onlyYes: true });
    expect(await findPromotionContact({ email: mail("never") })).toBeNull();
  });

  it("records a yes with when, where and the wording version, and an unticked form later doesn't undo it", async () => {
    await saveFormPromotions({ email: `  ${mail("yes").toUpperCase()} `, phoneE164: "242-555-01" + String(randomInt(70, 80)), choice: { email: true, text: true }, source: "registration" });
    const contact = await findPromotionContact({ email: mail("yes") });
    expect(contact).toMatchObject({ email: mail("yes"), emailOptIn: true, textOptIn: true });
    expect(contact!.phoneE164).toMatch(/^\+124255501\d\d$/);
    const { data: events } = await admin.from("promotion_consent_events").select("channel,granted,source,wording_version,created_at").eq("contact_id", contact!.id).order("channel");
    expect(events).toEqual([
      expect.objectContaining({ channel: "email", granted: true, source: "registration", wording_version: 1 }),
      expect.objectContaining({ channel: "text", granted: true, source: "registration", wording_version: 1 }),
    ]);

    await saveFormPromotions({ email: mail("yes"), choice: { email: false, text: false }, source: "booking" });
    expect((await findPromotionContact({ email: mail("yes") }))?.emailOptIn).toBe(true);
  });

  it("doesn't let a public form replace a contact's text number", async () => {
    const before = await findPromotionContact({ email: mail("yes") });
    await saveFormPromotions({ email: mail("yes"), phoneE164: "242-555-0199", choice: { email: false, text: true }, source: "booking" });
    expect((await findPromotionContact({ email: mail("yes") }))?.phoneE164).toBe(before!.phoneE164);
  });

  it("never says yes to texts without a phone number", async () => {
    await saveFormPromotions({ email: mail("nophone"), phoneE164: null, choice: { email: false, text: true }, source: "booking" });
    expect(await findPromotionContact({ email: mail("nophone") })).toBeNull();
    const { error } = await admin.from("promotion_contacts").insert({ email: mail("nophone"), text_opt_in: true });
    expect(error?.code).toBe("23514");
  });

  it("keeps emails lower-case in the table", async () => {
    const { error } = await admin.from("promotion_contacts").insert({ email: `Mixed-${mail("case")}` });
    expect(error?.code).toBe("23514");
  });
});

describe("My account → Contact preferences", () => {
  it("needs a signed-in person", async () => {
    signedIn.session = null;
    const res = await savePreferences(new Request("http://localhost/api/account/contact-preferences", { method: "PATCH", body: JSON.stringify({ email: true }) }));
    expect(res.status).toBe(401);
  });

  it("switches each channel on and off for the account's own email, and refuses texts without a phone", async () => {
    signedIn.session = { userId: crypto.randomUUID(), email: mail("account"), profile: { phoneE164: null } };
    const patch = (body: unknown) => savePreferences(new Request("http://localhost/api/account/contact-preferences", { method: "PATCH", body: JSON.stringify(body) }));
    // user_id references auth.users, so the account is a real TEST user.
    const created = await admin.auth.admin.createUser({ email: mail("account"), email_confirm: true });
    signedIn.session.userId = created.data.user!.id;
    try {
      expect((await patch({ email: true, text: true })).status).toBe(400);
      const on = await patch({ email: true, text: false });
      expect(await on.json()).toMatchObject({ ok: true, email: true, text: false });
      const off = await patch({ email: false, text: false });
      expect(await off.json()).toMatchObject({ ok: true, email: false });
      const contact = await findPromotionContact({ userId: signedIn.session.userId });
      const { data: events } = await admin.from("promotion_consent_events").select("granted,source").eq("contact_id", contact!.id).order("id");
      expect(events).toEqual([{ granted: true, source: "account" }, { granted: false, source: "account" }]);
    } finally {
      await admin.auth.admin.deleteUser(signedIn.session.userId);
      signedIn.session = null;
    }
  });
});

describe("one-click unsubscribe", () => {
  it("works without signing in, from a mail app's button and from the page", async () => {
    const contact = await recordPromotionChoice({ email: mail("unsub"), choice: { email: true }, source: "booking", onlyYes: true });
    const token = contact!.unsubscribeToken;
    expect(token).toMatch(/^[0-9a-f]{64}$/);

    const oneClick = await unsubscribe(new Request(`http://localhost/api/promotions/unsubscribe?t=${token}`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "List-Unsubscribe=One-Click" }));
    expect(oneClick.status).toBe(200);
    expect((await findPromotionContact({ email: mail("unsub") }))?.emailOptIn).toBe(false);

    await recordPromotionChoice({ email: mail("unsub"), choice: { email: true }, source: "account" });
    const form = new FormData();
    form.set("t", token);
    form.set("from", "page");
    const page = await unsubscribe(new Request("http://localhost/api/promotions/unsubscribe", { method: "POST", body: form }));
    expect(page.status).toBe(303);
    expect(page.headers.get("location")).toBe("http://localhost/unsubscribe?done=1");
    expect((await findPromotionContact({ email: mail("unsub") }))?.emailOptIn).toBe(false);
  });

  it("refuses a made-up token", async () => {
    expect(await unsubscribeByToken("0".repeat(64))).toBe(false);
    const res = await unsubscribe(new Request(`http://localhost/api/promotions/unsubscribe?t=${"0".repeat(64)}`, { method: "POST" }));
    expect(res.status).toBe(404);
    const bad = await unsubscribe(new Request("http://localhost/api/promotions/unsubscribe?t=nope", { method: "POST" }));
    expect(bad.status).toBe(400);
  });
});

describe("sending and exporting", () => {
  it("won't send an offers email to someone who hasn't said yes", async () => {
    expect(await sendPromotionEmail({ to: mail("never"), subject: "TEST", html: "<p>TEST</p>" })).toBe("not_opted_in");
    expect(await sendPromotionEmail({ to: mail("unsub"), subject: "TEST", html: "<p>TEST</p>" })).toBe("not_opted_in");
  });

  it("doesn't use a yes typed on a form until the person confirms it on My account", async () => {
    // mail("yes") said yes on a registration form: stored, but not exported or sent to.
    expect((await listEmailOptIns()).some((row) => row.email === mail("yes"))).toBe(false);
    expect(await sendPromotionEmail({ to: mail("yes"), subject: "TEST", html: "<p>TEST</p>" })).toBe("not_opted_in");
    await recordPromotionChoice({ email: mail("yes"), choice: { email: true }, source: "account" });
    expect((await listEmailOptIns()).find((row) => row.email === mail("yes"))).toMatchObject({ source: "account" });
  });

  it("exports only those who currently say yes by email, and logs the export", async () => {
    await recordPromotionChoice({ email: mail("export"), choice: { email: true }, source: "signup", onlyYes: true });
    const listed = await listEmailOptIns();
    expect(listed.find((row) => row.email === mail("export"))).toMatchObject({ source: "signup", wordingVersion: 1 });
    expect(listed.some((row) => row.email === mail("unsub"))).toBe(false);
    expect(listed.some((row) => row.email === mail("never"))).toBe(false);

    const res = await exportOptIns(new Request("http://localhost/api/admin/promotions/export"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    const csv = await res.text();
    expect(csv).toContain("Email,Said yes on,Where,Wording version");
    expect(csv).toContain(mail("export"));
    expect(audit.calls).toContainEqual(expect.objectContaining({ action: "promotions.email_opt_ins_exported" }));

    const crossSite = await exportOptIns(new Request("http://localhost/api/admin/promotions/export", { headers: { "sec-fetch-site": "cross-site" } }));
    expect(crossSite.status).toBe(403);
  });
});

describe.skipIf(!publishable)("browser roles", () => {
  it("can't read or write either table", async () => {
    const browser = createClient(url, publishable!, { auth: { persistSession: false } });
    for (const table of ["promotion_contacts", "promotion_consent_events"]) {
      const read = await browser.from(table).select("*").limit(1);
      expect(read.data ?? []).toEqual([]);
    }
    const write = await browser.from("promotion_contacts").insert({ email: mail("browser") });
    expect(write.error).not.toBeNull();
  });
});
