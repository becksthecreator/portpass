import { createHash, randomBytes } from "node:crypto";

// Staff invite links (migration 202610280027, Security's design review with
// D1 and D2). Pure rules, shared by the routes and their tests.

export const INVITE_HOURS = 48;
export const MAX_OPEN_INVITES = 10;
export const INVITE_ROLES = ["coach", "helper"] as const;
export type InviteRole = (typeof INVITE_ROLES)[number];

// A coach unless the maker chose helper; never admin or CEO.
export function inviteRoleOf(value: unknown): InviteRole | null {
  if (value === undefined || value === null || value === "") return "coach";
  return (INVITE_ROLES as readonly unknown[]).includes(value) ? (value as InviteRole) : null;
}

// 18 random bytes: 144 bits, 24 URL-safe characters. Only the hash is kept.
export function newInviteToken(): string {
  return randomBytes(18).toString("base64url");
}

export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{24}$/;

export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// D1: the token goes after "#", so it never reaches a server log, the
// analytics' page paths or a Referer header.
export function inviteLink(origin: string, token: string): string {
  return `${origin}/futprep/staff/join#${token}`;
}

export const INVITE_INVALID = "This link has expired or was already used. Ask your coach lead for a new one.";

const ACCOUNT_KEY_PATTERN = /^[a-z0-9_-]{3,40}$/;
const PIN_PATTERN = /^\d{6,12}$/;
const LIMITS = { displayName: 80, positionTitle: 60, bio: 600 } as const;

// Text shown publicly once approved: control characters and zero-width
// characters out, spaces collapsed (new lines kept in the bio), trimmed and
// capped. React escapes it when shown.
export function cleanText(value: unknown, max: number, keepLines = false): string {
  const text = typeof value === "string" ? value : "";
  const stripped = text
    .normalize("NFC")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, "")
    .replace(keepLines ? /[\u0000-\u0009\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, " ");
  const collapsed = keepLines
    ? stripped.split("\n").map((line) => line.replace(/\s+/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n")
    : stripped.replace(/\s+/g, " ");
  return collapsed.trim().slice(0, max).trim();
}

export type JoinInput = { token: string; accountKey: string; pin: string; displayName: string; positionTitle: string; bio: string };
export type JoinProblem = "token" | "account_key" | "pin" | "pin_mismatch" | "display_name";

export function joinProblemMessage(problem: JoinProblem): string {
  switch (problem) {
    case "token": return INVITE_INVALID;
    case "account_key": return "Account name: 3 to 40 characters, lowercase letters, numbers, - or _.";
    case "pin": return "PIN: 6 to 12 digits, not all the same digit, and not your account name.";
    case "pin_mismatch": return "The two PINs don't match.";
    case "display_name": return "Enter your name as parents should see it.";
  }
}

// The join form's body, checked field by field. The role is never read
// from it: it comes from the invite row.
export function parseJoin(body: Record<string, unknown>): { ok: true; value: JoinInput } | { ok: false; problem: JoinProblem } {
  const token = typeof body.token === "string" ? body.token.trim() : "";
  if (!TOKEN_PATTERN.test(token)) return { ok: false, problem: "token" };
  const accountKey = typeof body.accountKey === "string" ? body.accountKey.trim().toLowerCase() : "";
  if (!ACCOUNT_KEY_PATTERN.test(accountKey)) return { ok: false, problem: "account_key" };
  const pin = typeof body.pin === "string" ? body.pin : "";
  if (!PIN_PATTERN.test(pin) || new Set(pin).size === 1 || pin === accountKey) return { ok: false, problem: "pin" };
  if (body.pinAgain !== pin) return { ok: false, problem: "pin_mismatch" };
  const displayName = cleanText(body.displayName, LIMITS.displayName);
  if (!displayName) return { ok: false, problem: "display_name" };
  const positionTitle = cleanText(body.positionTitle, LIMITS.positionTitle) || "Coach";
  const bio = cleanText(body.bio, LIMITS.bio, true);
  return { ok: true, value: { token, accountKey, pin: pin, displayName, positionTitle, bio } };
}

// A profile address that is the person's name plus a short random part, so
// two coaches with one name never clash.
export function profileSlug(displayName: string): string {
  const base = displayName.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036F]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "coach";
  return `${base}-${randomBytes(2).toString("hex")}`;
}
