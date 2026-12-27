import { randomInt } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// One phone per account, and emails stored trimmed and lower-case (Dec
// 2026), against the local Supabase stack with every migration applied.
// TEST accounts and TEST numbers (242-555-01xx) only; all deleted after.
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [], get: () => undefined, set: () => undefined, delete: () => undefined }),
  headers: async () => new Headers(),
}));
// Lets a test make the phone check fail (a database hiccup) or wrongly say
// "free" (another account took the number between the check and the save).
const check = vi.hoisted(() => ({ mode: "real" as "real" | "fail" | "free" }));
vi.mock("@/db/accounts", async (original) => {
  const real = await original<typeof import("@/db/accounts")>();
  return { ...real, phoneTakenBy: (...args: Parameters<typeof real.phoneTakenBy>) => (check.mode === "fail" ? Promise.reject(new Error("TEST: check failed")) : check.mode === "free" ? Promise.resolve(null) : real.phoneTakenBy(...args)) };
});

import { PHONE_TAKEN_MESSAGE, phoneTakenBy, getProfile } from "./accounts";
import { bootstrapUser } from "@/lib/auth/bootstrap";
import { POST as send } from "@/app/api/auth/send/route";

const admin = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
const TAG = crypto.randomUUID().slice(0, 8);
const PHONE = `+124255501${randomInt(90, 100)}`;
const emailA = `test-delete-phone-a-${TAG}@test.portpass.local`;
const emailB = `test-delete-phone-b-${TAG}@test.portpass.local`;
const users: string[] = [];
let personId: number | null = null;

async function account(email: string, phone: string | null): Promise<string> {
  const created = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: phone ? { full_name: "TEST delete", phone_e164: phone } : { full_name: "TEST delete" } });
  if (created.error || !created.data.user) throw new Error(`Could not create the test user: ${created.error?.message}`);
  users.push(created.data.user.id);
  return created.data.user.id;
}

describe("one phone per account", () => {
  let a = "";
  let b = "";

  beforeAll(async () => {
    // Free the TEST number in case an earlier run left it behind.
    await admin.from("profiles").update({ phone_e164: null }).eq("phone_e164", PHONE);
    a = await account(emailA, PHONE);
    const userA = (await admin.auth.admin.getUserById(a)).data.user!;
    await bootstrapUser(userA);
    b = await account(emailB, null);
  });

  afterAll(async () => {
    for (const id of users) await admin.auth.admin.deleteUser(id);
    if (personId) await admin.from("people").delete().eq("id", personId);
  });

  it("keeps the number on the first account", async () => {
    expect((await getProfile(a))?.phoneE164).toBe(PHONE);
  });

  it("refuses the same number on a second account in the database", async () => {
    const { error } = await admin.from("profiles").upsert({ user_id: b, full_name: "TEST delete", phone_e164: PHONE });
    expect(error?.code).toBe("23505");
  });

  it("says which account has it, but not to that account itself or its own email", async () => {
    expect(await phoneTakenBy(PHONE, { userId: b })).toBe(a);
    expect(await phoneTakenBy(PHONE, { userId: a })).toBeNull();
    expect(await phoneTakenBy(PHONE, { email: emailA.toUpperCase() })).toBeNull();
    expect(await phoneTakenBy("+12425550189", { userId: b })).toBeNull();
  });

  it("never fails a sign-in over it: the taken number is left off the second account", async () => {
    const third = await account(`test-delete-phone-c-${TAG}@test.portpass.local`, PHONE);
    const user = (await admin.auth.admin.getUserById(third)).data.user!;
    await expect(bootstrapUser(user)).resolves.toEqual({ created: true });
    const profile = await getProfile(third);
    expect(profile).not.toBeNull();
    expect(profile?.phoneE164).toBeNull();
  });

  it("still signs in when the check itself fails: the new number is left off, not saved over another account's", async () => {
    const fourth = await account(`test-delete-phone-e-${TAG}@test.portpass.local`, PHONE);
    const user = (await admin.auth.admin.getUserById(fourth)).data.user!;
    check.mode = "fail";
    try {
      await expect(bootstrapUser(user)).resolves.toEqual({ created: true });
    } finally {
      check.mode = "real";
    }
    expect((await getProfile(fourth))?.phoneE164).toBeNull();
    expect((await getProfile(a))?.phoneE164).toBe(PHONE);
  });

  it("still signs in when the number is taken between the check and the save", async () => {
    const fifth = await account(`test-delete-phone-f-${TAG}@test.portpass.local`, PHONE);
    const user = (await admin.auth.admin.getUserById(fifth)).data.user!;
    check.mode = "free";
    try {
      await expect(bootstrapUser(user)).resolves.toEqual({ created: true });
    } finally {
      check.mode = "real";
    }
    const profile = await getProfile(fifth);
    expect(profile).not.toBeNull();
    expect(profile?.phoneE164).toBeNull();
    expect((await getProfile(a))?.phoneE164).toBe(PHONE);
  });

  it("sign-up says so in plain words before any code is sent", async () => {
    const response = await send(
      new Request("http://localhost:3000/api/auth/send", {
        method: "POST",
        headers: { "Content-Type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify({ email: `test-delete-phone-d-${TAG}@test.portpass.local`, mode: "signup", fullName: "TEST delete", phone: PHONE.replace("+1242", "") }),
      }),
    );
    expect(response.status).toBe(409);
    const body = (await response.json()) as { error?: string; code?: string };
    expect(body).toEqual({ error: PHONE_TAKEN_MESSAGE, code: "phone_taken" });
    const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
    expect(data.users.some((user) => user.email === `test-delete-phone-d-${TAG}@test.portpass.local`)).toBe(false);
  });

  it("leaves shared family numbers alone on people", async () => {
    const one = await admin.from("people").insert({ name: "TEST delete one", phone_e164: PHONE }).select("id").single();
    expect(one.error).toBeNull();
    personId = Number(one.data!.id);
    const two = await admin.from("people").insert({ name: "TEST delete two", phone_e164: PHONE }).select("id").single();
    expect(two.error).toBeNull();
    await admin.from("people").delete().eq("id", two.data!.id);
  });
});

describe("emails stored trimmed and lower-case", () => {
  it("are tidied by the database whatever writes them", async () => {
    const typed = `  Test-Delete-Mixed-${TAG}@Test.PortPass.Local `;
    const row = await admin.from("people").insert({ name: "TEST delete email", email: typed }).select("id,email").single();
    expect(row.error).toBeNull();
    expect(row.data!.email).toBe(typed.trim().toLowerCase());
    const changed = await admin.from("people").update({ email: `UPPER-${TAG}@TEST.PORTPASS.LOCAL` }).eq("id", row.data!.id).select("email").single();
    expect(changed.data!.email).toBe(`upper-${TAG}@test.portpass.local`);
    await admin.from("people").delete().eq("id", row.data!.id);
  });

  it("covers the contact forms' tables too", async () => {
    const lead = await admin.from("interest_submissions").insert({ category: "venues", name: "TEST delete", email: ` Test-Delete-${TAG}@Example.COM` }).select("id,email").single();
    if (lead.error) throw new Error(lead.error.message);
    expect(lead.data!.email).toBe(`test-delete-${TAG}@example.com`);
    await admin.from("interest_submissions").delete().eq("id", lead.data!.id);
  });
});
