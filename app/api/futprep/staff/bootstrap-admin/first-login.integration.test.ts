import { createClient } from "@supabase/supabase-js";
import { randomInt } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { hasAnyStaffAccount } from "@/app/futprep/staff-auth";
import { POST } from "./route";

// The platform-owner check (with the second step) is route.test.ts's; here
// the owner has passed it, and the question is what the first login is.
vi.mock("@/lib/auth/admin", () => ({ requireAdminApi: async () => ({ ok: true, session: { userId: "test-founder", platformRole: "platform_owner" } }) }));

// Against the local Supabase stack only. Futprep's first login is its CEO
// (Alex, 1 Dec 2026): only a CEO login can make a CEO login, so a first
// login made as admin could never lead to one. For this file the seeded
// Futprep logins lose their PIN hash, so there are none; afterAll puts
// each one back exactly and deletes the TEST login. The PIN is drawn at
// random and written nowhere but the request body.
const db = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
const FUTPREP_ORG_ID = 1; // as app/futprep/staff-auth.ts reads it
const NEW_LOGIN = `test-delete-ceo-${Date.now().toString(36)}`;
let stashed: Array<{ id: number; pin_hash: string }> = [];

beforeAll(async () => {
  const { data, error } = await db()
    .from("staff_members")
    .select("id,pin_hash")
    .eq("organization_id", FUTPREP_ORG_ID)
    .not("account_key", "is", null)
    .not("pin_hash", "is", null);
  if (error) throw new Error(`could not read the logins: ${error.message}`);
  stashed = (data ?? []).map((row) => ({ id: Number(row.id), pin_hash: String(row.pin_hash) }));
  if (stashed.length > 0) {
    const { error: offError } = await db().from("staff_members").update({ pin_hash: null }).in("id", stashed.map((row) => row.id));
    if (offError) throw new Error(`could not hide the logins: ${offError.message}`);
  }
});

afterAll(async () => {
  await db().from("staff_members").delete().eq("account_key", NEW_LOGIN);
  for (const row of stashed) await db().from("staff_members").update({ pin_hash: row.pin_hash }).eq("id", row.id);
});

describe("Futprep's first login, made by a platform owner", () => {
  it("is the CEO's, and signs them in", async () => {
    expect(await hasAnyStaffAccount()).toBe(false);
    const answer = await POST(new Request("http://localhost/api/futprep/staff/bootstrap-admin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "TEST CEO (delete)", accountKey: NEW_LOGIN, pin: `test password ${randomInt(1000, 9999)}` }) }));
    expect(answer.status).toBe(200);
    expect(answer.headers.get("set-cookie") ?? "").toContain("portpass_futprep_staff=");
    const { data } = await db().from("staff_members").select("role,organization_id,active").eq("account_key", NEW_LOGIN).single();
    expect(data).toEqual({ role: "ceo", organization_id: FUTPREP_ORG_ID, active: true });
  });

  it("then shuts: a second try is refused and makes no row", async () => {
    const second = `${NEW_LOGIN}-2`;
    const answer = await POST(new Request("http://localhost/api/futprep/staff/bootstrap-admin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "TEST second (delete)", accountKey: second, pin: `test password ${randomInt(1000, 9999)}` }) }));
    expect(answer.status).toBe(409);
    const { count } = await db().from("staff_members").select("id", { count: "exact", head: true }).eq("account_key", second);
    expect(count).toBe(0);
  });
});
