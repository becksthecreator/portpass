import "server-only";
import { randomBytes } from "node:crypto";
import { getSupabaseAdmin } from "@/db/supabase";

// Nobody keeps a password chosen before the inbox was proven (normal
// sign-in, security review of #311). Our sign-up sets a random password
// nobody knows, but an account can also be made straight through
// Supabase's API with a password of the maker's choosing. So the first
// time a session appears for an email-and-password account -- by the
// emailed link (/api/auth/confirm), a 6-digit code (/api/auth/verify) or
// Google (/api/auth/callback) -- whatever password it had is replaced with
// a new random one and every other session ends, before that session is
// handed back and before bootstrapUser runs. The server then stamps
// app_metadata.pp_password_rotated_at (only the service role can write
// app_metadata), so it happens once. A password chosen after that, through
// "Choose a password" or a reset, is the owner's.
//
// Password sign-in (/api/auth/password/signin) refuses an account without
// the stamp: its password was never set through a proven inbox.

export const ROTATED_MARK = "pp_password_rotated_at";

// 32 random bytes (256 bits), never stored, logged or returned. The fixed
// "Aa1!" makes sure it passes Supabase's "required characters" rule
// whichever one is chosen in the dashboard; the randomness is all in the
// 32 bytes.
export function randomPassword(): string {
  return `Aa1!${randomBytes(32).toString("base64url")}`;
}

type AuthUserLike = {
  id: string;
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
  identities?: { provider?: string | null }[] | null;
};

// An email (password-capable) identity and no stamp yet. Supabase puts
// email + password and emailed-code accounts under the "email" provider; a
// Google-only account has no password to worry about. When Supabase sends
// no identities, an account with an email is treated as one.
export function needsPasswordRotation(user: AuthUserLike): boolean {
  if (!user.email) return false;
  if (typeof user.app_metadata?.[ROTATED_MARK] === "string") return false;
  if (Array.isArray(user.identities)) return user.identities.some((identity) => identity?.provider === "email");
  return true;
}

type AdminAuth = {
  updateUserById(uid: string, attributes: { password: string; app_metadata: Record<string, unknown> }): Promise<{ error: unknown }>;
  generateLink(params: { type: "magiclink"; email: string }): Promise<{ data: { properties?: { hashed_token?: string | null } | null } | null; error: unknown }>;
  signOut(jwt: string, scope?: "global" | "local" | "others"): Promise<{ error: unknown }>;
};

export type IssuedSession = { access_token: string; refresh_token: string };

// Proves a one-time token hash on the caller's own client (so its cookies,
// or a detached client's memory, get the new session) and returns it.
export type Reissue = (tokenHash: string) => Promise<IssuedSession | null>;

export type FirstConfirmation = { rotated: false } | { rotated: true; session: IssuedSession };

// Replacing a password through the admin API ends EVERY session of that
// user, the one just made by the link, code or Google included (CI on
// 31f07f1: code sign-in answered 503). So after the rotation the server
// asks Supabase for a one-time magic-link token (generateLink sends no
// email), proves it on the caller's client to hand this person a fresh
// session, and only then ends any other session still alive.
//
// Throws when it should have rotated and couldn't finish: the caller signs
// out and asks them to try again, rather than keep a password someone else
// may know.
export async function secureFirstConfirmation(
  user: AuthUserLike,
  reissue: Reissue,
  admin: AdminAuth = getSupabaseAdmin().auth.admin,
  now: Date = new Date(),
): Promise<FirstConfirmation> {
  // An email identity with no address to reissue to can't be finished:
  // fail closed rather than keep a password someone else may know.
  if (Array.isArray(user.identities) && user.identities.some((identity) => identity?.provider === "email") && !user.email && typeof user.app_metadata?.[ROTATED_MARK] !== "string") {
    throw new Error("first_confirmation_no_email");
  }
  if (!needsPasswordRotation(user) || !user.email) return { rotated: false };
  const { error } = await admin.updateUserById(user.id, { password: randomPassword(), app_metadata: { [ROTATED_MARK]: now.toISOString() } });
  if (error) throw new Error("first_confirmation_rotate_failed");

  const { data: link, error: linkError } = await admin.generateLink({ type: "magiclink", email: user.email });
  const tokenHash = link?.properties?.hashed_token;
  if (linkError || !tokenHash) throw new Error("first_confirmation_reissue_failed");
  const session = await reissue(tokenHash);
  if (!session?.access_token || !session.refresh_token) throw new Error("first_confirmation_reissue_failed");

  const { error: signOutError } = await admin.signOut(session.access_token, "others");
  if (signOutError) throw new Error("first_confirmation_signout_failed");
  return { rotated: true, session };
}

// The usual reissue: prove the magic-link token on a Supabase auth client.
type OtpClient = {
  auth: {
    verifyOtp(params: { token_hash: string; type: "magiclink" }): Promise<{ data: { session: IssuedSession | null }; error: unknown }>;
  };
};
export function reissueOn(client: OtpClient): Reissue {
  return async (tokenHash) => {
    const { data, error } = await client.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
    if (error || !data.session) return null;
    return { access_token: data.session.access_token, refresh_token: data.session.refresh_token };
  };
}
