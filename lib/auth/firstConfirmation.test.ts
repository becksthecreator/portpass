import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/db/supabase", () => ({ getSupabaseAdmin: () => { throw new Error("tests pass their own admin"); } }));

import { needsPasswordRotation, randomPassword, reissueOn, ROTATED_MARK, secureFirstConfirmation } from "./firstConfirmation";

// Pre-account takeover (security review of #311): someone registers
// another person's address first -- through our sign-up or straight
// through Supabase's API with a password of their choosing. The first time
// a session appears for that account (link, 6-digit code or Google), its
// password is replaced and every other session ends, before the session is
// handed back. The server's stamp in app_metadata makes it happen once.
const NOW = new Date("2026-11-29T12:00:00Z");

function fakeAdmin(errors: { update?: unknown; link?: unknown; signOut?: unknown } = {}) {
  return {
    updateUserById: vi.fn(async (_id: string, _attrs: { password: string; app_metadata: Record<string, unknown> }) => ({ error: errors.update ?? null })),
    generateLink: vi.fn(async (_params: { type: "magiclink"; email: string }) =>
      errors.link ? { data: null, error: errors.link } : { data: { properties: { hashed_token: "hash-1" } }, error: null },
    ),
    signOut: vi.fn(async (_jwt: string, _scope?: "global" | "local" | "others") => ({ error: errors.signOut ?? null })),
  };
}

const FRESH = { access_token: "fresh-access", refresh_token: "fresh-refresh" };
const goodReissue = () => vi.fn(async (_hash: string) => FRESH);

const emailAccount = (extra: Record<string, unknown> = {}) => ({ id: "u1", email: "a@example.com", identities: [{ provider: "email" }], app_metadata: { provider: "email" }, ...extra });

describe("randomPassword", () => {
  it("is 32 random bytes behind a fixed Aa1! (for any required-characters rule), different every time", () => {
    const a = randomPassword();
    expect(a.startsWith("Aa1!")).toBe(true);
    expect(Buffer.from(a.slice(4), "base64url")).toHaveLength(32);
    expect(a).not.toBe(randomPassword());
  });
});

describe("needsPasswordRotation", () => {
  it("is true for an email account the server hasn't stamped yet", () => {
    expect(needsPasswordRotation(emailAccount())).toBe(true);
  });

  it("is true for an account with Google and an email identity someone else made first", () => {
    expect(needsPasswordRotation(emailAccount({ identities: [{ provider: "google" }, { provider: "email" }] }))).toBe(true);
  });

  it("is false once stamped, and for a Google-only account", () => {
    expect(needsPasswordRotation(emailAccount({ app_metadata: { [ROTATED_MARK]: NOW.toISOString() } }))).toBe(false);
    expect(needsPasswordRotation(emailAccount({ identities: [{ provider: "google" }] }))).toBe(false);
  });

  it("treats an email account without identities as one that needs it, and a user with no email as not", () => {
    expect(needsPasswordRotation({ id: "u", email: "a@example.com" })).toBe(true);
    expect(needsPasswordRotation({ id: "u", email: null })).toBe(false);
  });

  it("ignores a stamp that isn't the server's string (user_metadata can't set it anyway)", () => {
    expect(needsPasswordRotation(emailAccount({ app_metadata: { [ROTATED_MARK]: true } }))).toBe(true);
  });
});

describe("secureFirstConfirmation", () => {
  it("replaces the password, stamps it, hands back a fresh session, then ends every other session", async () => {
    const admin = fakeAdmin();
    const reissue = goodReissue();
    expect(await secureFirstConfirmation(emailAccount(), reissue, admin, NOW)).toEqual({ rotated: true, session: FRESH });
    const [id, attrs] = admin.updateUserById.mock.calls[0];
    expect(id).toBe("u1");
    expect(attrs.password.startsWith("Aa1!")).toBe(true);
    expect(attrs.app_metadata).toEqual({ [ROTATED_MARK]: "2026-11-29T12:00:00.000Z" });
    // The admin password change ends every session, the new one included,
    // so a one-time token (no email sent) is proven for a fresh one...
    expect(admin.generateLink).toHaveBeenCalledWith({ type: "magiclink", email: "a@example.com" });
    expect(reissue).toHaveBeenCalledWith("hash-1");
    // ...in that order, and "others" is ended from the fresh session.
    expect(admin.updateUserById.mock.invocationCallOrder[0]).toBeLessThan(admin.generateLink.mock.invocationCallOrder[0]);
    expect(admin.signOut).toHaveBeenCalledWith("fresh-access", "others");
  });

  it("leaves an account it already rotated alone", async () => {
    const admin = fakeAdmin();
    const reissue = goodReissue();
    expect(await secureFirstConfirmation(emailAccount({ app_metadata: { [ROTATED_MARK]: "2026-11-01T00:00:00Z" } }), reissue, admin, NOW)).toEqual({ rotated: false });
    expect(admin.updateUserById).not.toHaveBeenCalled();
    expect(admin.generateLink).not.toHaveBeenCalled();
    expect(reissue).not.toHaveBeenCalled();
    expect(admin.signOut).not.toHaveBeenCalled();
  });

  it("fails closed when any step can't finish", async () => {
    await expect(secureFirstConfirmation(emailAccount(), goodReissue(), fakeAdmin({ update: { message: "down" } }), NOW)).rejects.toThrow("first_confirmation_rotate_failed");
    await expect(secureFirstConfirmation(emailAccount(), goodReissue(), fakeAdmin({ link: { message: "down" } }), NOW)).rejects.toThrow("first_confirmation_reissue_failed");
    await expect(secureFirstConfirmation(emailAccount(), vi.fn(async () => null), fakeAdmin(), NOW)).rejects.toThrow("first_confirmation_reissue_failed");
    await expect(secureFirstConfirmation(emailAccount(), goodReissue(), fakeAdmin({ signOut: { message: "down" } }), NOW)).rejects.toThrow("first_confirmation_signout_failed");
  });

  it("fails closed for an email identity with no address on the user, instead of skipping", async () => {
    const admin = fakeAdmin();
    await expect(secureFirstConfirmation(emailAccount({ email: "" }), goodReissue(), admin, NOW)).rejects.toThrow("first_confirmation_no_email");
    await expect(secureFirstConfirmation(emailAccount({ email: null }), goodReissue(), admin, NOW)).rejects.toThrow("first_confirmation_no_email");
    expect(admin.updateUserById).not.toHaveBeenCalled();
    // A Google-only or phone-only account with no email is not an email identity: nothing to rotate.
    expect(await secureFirstConfirmation({ id: "u2", email: null, identities: [{ provider: "google" }] }, goodReissue(), admin, NOW)).toEqual({ rotated: false });
  });
});

describe("reissueOn", () => {
  it("proves the token as a magic link on the given client and returns its session", async () => {
    const verifyOtp = vi.fn(async () => ({ data: { session: { ...FRESH, user: {} } }, error: null }));
    expect(await reissueOn({ auth: { verifyOtp } })("hash-1")).toEqual(FRESH);
    expect(verifyOtp).toHaveBeenCalledWith({ token_hash: "hash-1", type: "magiclink" });
  });

  it("returns null when the token isn't accepted", async () => {
    const verifyOtp = vi.fn(async () => ({ data: { session: null }, error: { message: "expired" } }));
    expect(await reissueOn({ auth: { verifyOtp } })("hash-1")).toBeNull();
  });
});
