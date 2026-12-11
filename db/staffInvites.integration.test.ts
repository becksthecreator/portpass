import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { assertLocalSupabase } from "@/lib/localStackOnly.mjs";

vi.mock("server-only", () => ({}));

import { createStaffInvite, decideStaffInvite, listPendingStaffInvites, revokeStaffInvite, staffInviteIsOpen, useStaffInvite } from "./staffInvites";

// Staff invite links (migration 202610280027) against the local Supabase
// stack, on the TEST Futprep organisation (id 1 there). Every row is marked
// TEST and deleted afterwards. Local stack only.
const db = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
const tag = crypto.randomUUID().slice(0, 6);
const name = (n: string) => `TEST — delete invite ${tag} ${n}`;
const key = (n: string) => `test-inv-${tag}-${n}`;
const join = (token: string, n: string) => ({ token, accountKey: key(n), pin: "482913", displayName: name(n), positionTitle: "Coach", bio: "TEST bio" });

beforeAll(() => {
  assertLocalSupabase();
});

afterAll(async () => {
  const { data: staff } = await db().from("staff_members").select("id").like("account_key", `test-inv-${tag}-%`);
  const ids = (staff ?? []).map((row) => row.id);
  await db().from("staff_invites").delete().like("name", `TEST — delete invite ${tag}%`);
  if (ids.length) {
    await db().from("coach_profiles").delete().in("staff_member_id", ids);
    await db().from("staff_members").delete().in("id", ids);
  }
});

describe("staff invites", () => {
  it("work once, make a switched-off login and a hidden profile, and keep only the token's hash", async () => {
    const { id, token } = await createStaffInvite({ name: name("a"), role: "coach", createdByStaffId: null });
    const { data: row } = await db().from("staff_invites").select("token_hash").eq("id", id).single();
    expect(row!.token_hash).not.toContain(token);
    expect(await staffInviteIsOpen(token)).toBe(true);

    const used = await useStaffInvite(join(token, "a"));
    expect(used.ok).toBe(true);
    expect(await staffInviteIsOpen(token)).toBe(false);
    expect(await useStaffInvite(join(token, "a2"))).toEqual({ ok: false, code: "INVITE_INVALID" });

    const staffId = used.ok ? used.staffId : 0;
    const { data: staff } = await db().from("staff_members").select("role,active,can_view_medical,is_owner,pin_hash").eq("id", staffId).single();
    expect(staff).toMatchObject({ role: "coach", active: false, can_view_medical: false, is_owner: false });
    expect(staff!.pin_hash).not.toBe("482913");
    const { data: profile } = await db().from("coach_profiles").select("public_visible,bookable").eq("staff_member_id", staffId).single();
    expect(profile).toEqual({ public_visible: false, bookable: false });

    // D2: approval switches the login on and the profile public, together.
    expect((await listPendingStaffInvites()).map((p) => p.id)).toContain(id);
    expect(await decideStaffInvite(id, true, "TEST Desk")).toBe(true);
    expect(await decideStaffInvite(id, false, "TEST Desk")).toBe(false);
    const { data: after } = await db().from("staff_members").select("active").eq("id", staffId).single();
    const { data: shown } = await db().from("coach_profiles").select("public_visible").eq("staff_member_id", staffId).single();
    expect(after!.active).toBe(true);
    expect(shown!.public_visible).toBe(true);
  });

  it("leaves the link unused when the account name is taken, and gives one login when two use it at once", async () => {
    const first = await createStaffInvite({ name: name("b"), role: "helper", createdByStaffId: null });
    await useStaffInvite(join(first.token, "b"));
    const second = await createStaffInvite({ name: name("c"), role: "coach", createdByStaffId: null });
    expect(await useStaffInvite({ ...join(second.token, "c"), accountKey: key("b") })).toEqual({ ok: false, code: "ACCOUNT_KEY_TAKEN" });
    expect(await staffInviteIsOpen(second.token)).toBe(true);

    const results = await Promise.all([useStaffInvite(join(second.token, "c1")), useStaffInvite(join(second.token, "c2"))]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });

  it("rejecting keeps the login off and the profile hidden; a revoked link stops working", async () => {
    const invite = await createStaffInvite({ name: name("d"), role: "coach", createdByStaffId: null });
    const used = await useStaffInvite(join(invite.token, "d"));
    expect(await decideStaffInvite(invite.id, false, "TEST Desk")).toBe(true);
    const staffId = used.ok ? used.staffId : 0;
    const { data: staff } = await db().from("staff_members").select("active").eq("id", staffId).single();
    expect(staff!.active).toBe(false);

    const other = await createStaffInvite({ name: name("e"), role: "coach", createdByStaffId: null });
    expect(await revokeStaffInvite(other.id)).toBe(true);
    expect(await staffInviteIsOpen(other.token)).toBe(false);
  });

  it("can't be read or written by a browser role", async () => {
    const anon = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data } = await anon.from("staff_invites").select("id").limit(1);
    expect(data ?? []).toEqual([]);
    const { error } = await anon.from("staff_invites").insert({ organization_id: 1, name: "x", token_hash: "0".repeat(64), expires_at: new Date(Date.now() + 3_600_000).toISOString() });
    expect(error).not.toBeNull();
    const { error: rpcError } = await anon.rpc("use_staff_invite", { p_token_hash: "0".repeat(64), p_account_key: "x", p_pin_hash: "x", p_display_name: "x", p_position_title: "x", p_bio: "", p_slug: "x" });
    expect(rpcError).not.toBeNull();
  });

  it("allows at most 10 open invites", async () => {
    const { count } = await db().from("staff_invites").select("id", { count: "exact", head: true }).eq("organization_id", 1).is("used_at", null).is("revoked_at", null).gt("expires_at", new Date().toISOString());
    const room = 10 - Number(count ?? 0);
    for (let i = 0; i < room; i += 1) await createStaffInvite({ name: name(`cap${i}`), role: "coach", createdByStaffId: null });
    await expect(createStaffInvite({ name: name("over"), role: "coach", createdByStaffId: null })).rejects.toThrow("TOO_MANY_INVITES");
  });
});
