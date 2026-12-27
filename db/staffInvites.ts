import "server-only";
import { getSupabaseAdmin, throwIfSupabaseError } from "./supabase";
import { hashPin } from "@/lib/pinHash";
import { hashInviteToken, INVITE_HOURS, MAX_OPEN_INVITES, newInviteToken, profileSlug, type InviteRole, type JoinInput } from "@/lib/staffInvite";

// Futprep's staff invites (migration 202610280027). Only the server reads
// or writes them; no token is ever stored, returned twice or logged.
const FUTPREP_ORG_ID = 1;

export type OpenInvite = { id: number; name: string; role: InviteRole; createdAt: string; expiresAt: string };
export type PendingInvite = { id: number; name: string; role: InviteRole; usedAt: string; accountKey: string | null; displayName: string | null; positionTitle: string | null; bio: string | null };

function errorCode(error: { message?: string } | null): string {
  const message = error?.message ?? "";
  for (const code of ["TOO_MANY_INVITES", "INVITE_INVALID", "ACCOUNT_KEY_TAKEN", "NAME_TAKEN", "INVALID_EXPIRY"]) if (message.includes(code)) return code;
  return "";
}

// A new invite for one person. The token is returned once, to be shown
// once as a link; only its hash is kept.
export async function createStaffInvite(input: { name: string; role: InviteRole; createdByStaffId: number | null }): Promise<{ id: number; token: string }> {
  const token = newInviteToken();
  const { data, error } = await getSupabaseAdmin().rpc("create_staff_invite", {
    p_organization_id: FUTPREP_ORG_ID, p_name: input.name, p_role: input.role, p_token_hash: hashInviteToken(token), p_created_by_staff_id: input.createdByStaffId, p_hours: INVITE_HOURS,
  });
  const code = errorCode(error);
  if (code) throw new Error(code);
  throwIfSupabaseError(error, "Could not make the invite");
  return { id: Number(data), token };
}

export async function listOpenStaffInvites(): Promise<OpenInvite[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("staff_invites")
    .select("id,name,role,created_at,expires_at")
    .eq("organization_id", FUTPREP_ORG_ID)
    .is("used_at", null)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  throwIfSupabaseError(error, "Could not load the invites");
  return (data ?? []).map((row) => ({ id: Number(row.id), name: String(row.name), role: row.role as InviteRole, createdAt: String(row.created_at), expiresAt: String(row.expires_at) }));
}

// True when an open invite was revoked now.
export async function revokeStaffInvite(id: number): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from("staff_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", FUTPREP_ORG_ID)
    .is("used_at", null)
    .is("revoked_at", null)
    .select("id");
  throwIfSupabaseError(error, "Could not revoke the invite");
  return (data ?? []).length === 1;
}

// Whether a link still works: not used, not revoked, not expired. The same
// false for every reason.
export async function staffInviteIsOpen(token: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from("staff_invites")
    .select("id")
    .eq("token_hash", hashInviteToken(token))
    .is("used_at", null)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  throwIfSupabaseError(error, "Could not check the invite");
  return Boolean(data);
}

// Spends the link and makes the switched-off login and the hidden profile,
// all or nothing (use_staff_invite). The PIN is hashed here; the database
// only ever sees the hash.
export async function useStaffInvite(input: JoinInput): Promise<{ ok: true; staffId: number } | { ok: false; code: "INVITE_INVALID" | "ACCOUNT_KEY_TAKEN" | "NAME_TAKEN" }> {
  const { data, error } = await getSupabaseAdmin().rpc("use_staff_invite", {
    p_token_hash: hashInviteToken(input.token), p_account_key: input.accountKey, p_pin_hash: await hashPin(input.pin),
    p_display_name: input.displayName, p_position_title: input.positionTitle, p_bio: input.bio, p_slug: profileSlug(input.displayName),
  });
  const code = errorCode(error);
  if (code === "INVITE_INVALID" || code === "ACCOUNT_KEY_TAKEN" || code === "NAME_TAKEN") return { ok: false, code };
  throwIfSupabaseError(error, "Could not use the invite");
  return { ok: true, staffId: Number(data) };
}

// Used invites still waiting for an admin, with what the person wrote.
export async function listPendingStaffInvites(): Promise<PendingInvite[]> {
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from("staff_invites")
    .select("id,name,role,used_at,used_staff_member_id,used_coach_profile_id")
    .eq("organization_id", FUTPREP_ORG_ID)
    .not("used_at", "is", null)
    .is("approved_at", null)
    .is("rejected_at", null)
    .order("used_at", { ascending: true });
  throwIfSupabaseError(error, "Could not load the invites waiting for approval");
  const rows = data ?? [];
  if (!rows.length) return [];
  const staffIds = rows.map((row) => row.used_staff_member_id).filter((id): id is number => id !== null);
  const coachIds = rows.map((row) => row.used_coach_profile_id).filter((id): id is number => id !== null);
  const [{ data: staff, error: staffError }, { data: coaches, error: coachError }] = await Promise.all([
    db.from("staff_members").select("id,account_key").in("id", staffIds.length ? staffIds : [0]),
    db.from("coach_profiles").select("id,display_name,position_title,bio").in("id", coachIds.length ? coachIds : [0]),
  ]);
  throwIfSupabaseError(staffError, "Could not load the new logins");
  throwIfSupabaseError(coachError, "Could not load the new profiles");
  const keyOf = new Map((staff ?? []).map((row) => [Number(row.id), (row.account_key as string | null) ?? null]));
  const profileOf = new Map((coaches ?? []).map((row) => [Number(row.id), row]));
  return rows.map((row) => {
    const profile = row.used_coach_profile_id === null ? undefined : profileOf.get(Number(row.used_coach_profile_id));
    return {
      id: Number(row.id), name: String(row.name), role: row.role as InviteRole, usedAt: String(row.used_at),
      accountKey: row.used_staff_member_id === null ? null : keyOf.get(Number(row.used_staff_member_id)) ?? null,
      displayName: (profile?.display_name as string | undefined) ?? null, positionTitle: (profile?.position_title as string | undefined) ?? null, bio: (profile?.bio as string | undefined) ?? null,
    };
  });
}

// Both lists for the staff screens; empty (and logged) if the table isn't
// there yet, so the Accounts and Team pages still open.
export async function staffInviteLists(): Promise<{ open: OpenInvite[]; pending: PendingInvite[]; maxOpen: number }> {
  try {
    const [open, pending] = await Promise.all([listOpenStaffInvites(), listPendingStaffInvites()]);
    return { open, pending, maxOpen: MAX_OPEN_INVITES };
  } catch (error) {
    console.error("staff invites: lists", error instanceof Error ? error.message.slice(0, 120) : "unknown error");
    return { open: [], pending: [], maxOpen: MAX_OPEN_INVITES };
  }
}

// Approve (login on and profile public, one step) or reject (both stay off).
// False when the invite isn't waiting any more.
export async function decideStaffInvite(id: number, approve: boolean, decidedBy: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin().rpc("decide_staff_invite", { p_organization_id: FUTPREP_ORG_ID, p_invite_id: id, p_approve: approve, p_decided_by: decidedBy });
  throwIfSupabaseError(error, "Could not save the decision");
  return data === true;
}
