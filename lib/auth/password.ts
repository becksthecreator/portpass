// Password sign-in (normal sign-in brief): the rules a new password must
// meet, and what each Supabase Auth error says to a person. Plain module,
// no server imports: the form uses the same rules to explain them before
// anything is sent, and the routes check them again.

export const PASSWORD_MIN = 10;
// Supabase's own ceiling (bcrypt reads 72 bytes); longer is refused here
// rather than silently cut.
export const PASSWORD_MAX = 72;

export const PASSWORD_HINT = `At least ${PASSWORD_MIN} characters, and not your email address.`;

// Null when the password is fine. The leaked-password check (Have I Been
// Pwned) is a Supabase setting; its answer comes back as weak_password and
// is turned into words by authErrorFor below.
export function passwordProblem(password: string, email: string): string | null {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (password.length > PASSWORD_MAX) return `Use ${PASSWORD_MAX} characters or fewer.`;
  if (new Set(password).size === 1) return "Use more than one kind of character.";
  const address = email.trim().toLowerCase();
  if (address && (password.trim().toLowerCase() === address || password.trim().toLowerCase() === address.split("@")[0])) {
    return "Don’t use your email address as your password.";
  }
  return null;
}

export type AuthStep = "signin" | "signup" | "forgot" | "resend" | "update";

export type AuthFailure = {
  error: string;
  // What the form does next: offer a resend, offer a reset, or just say it.
  code: "wrong_password" | "unconfirmed" | "weak_password" | "same_password" | "rate_limited" | "not_available" | "reauth" | "second_step" | "failed";
  status: number;
};

type ProviderError = { code?: string | null; status?: number | null; message?: string | null } | null | undefined;

// One sentence per Supabase Auth error, in plain words. Never the
// provider's own message (it can quote the address typed), and never
// anything that tells a stranger whether an email has an account: a
// wrong password and an unknown address read the same.
export function authErrorFor(error: ProviderError, step: AuthStep): AuthFailure {
  const code = error?.code ?? "";
  const message = error?.message ?? "";
  if (code === "invalid_credentials" || /invalid login credentials/i.test(message)) {
    return { error: "That email and password don’t match. Try again, or reset your password.", code: "wrong_password", status: 400 };
  }
  if (code === "email_not_confirmed" || /email not confirmed/i.test(message)) {
    return { error: "Confirm your email first: tap the link we sent when you made the account.", code: "unconfirmed", status: 403 };
  }
  if (code === "weak_password") {
    return { error: "Choose a stronger password. That one is too easy to guess, or it has shown up in a data leak somewhere else.", code: "weak_password", status: 400 };
  }
  if (code === "same_password") {
    return { error: "That’s the password you have now. Choose a new one.", code: "same_password", status: 400 };
  }
  if (code === "insufficient_aal") {
    return { error: SECOND_STEP_NEEDED, code: "second_step", status: 403 };
  }
  if (code === "reauthentication_needed") {
    return { error: "For your safety, ask for a new reset link and set the password from there.", code: "reauth", status: 403 };
  }
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || error?.status === 429 || /rate limit|too many/i.test(message)) {
    return { error: "Too many tries for now. Wait a few minutes and try again.", code: "rate_limited", status: 429 };
  }
  if (code === "signup_disabled" || code === "email_provider_disabled") {
    return { error: "Creating an account with a password isn’t switched on yet. Use “Email me a code instead”.", code: "not_available", status: 503 };
  }
  const fallback: Record<AuthStep, string> = {
    signin: "We couldn’t sign you in. Please try again.",
    signup: "We couldn’t create the account. Please try again.",
    forgot: "We couldn’t send the reset email. Please try again.",
    resend: "We couldn’t send the email again. Please try again.",
    update: "We couldn’t save the new password. Please try again.",
  };
  return { error: fallback[step], code: "failed", status: 400 };
}

// Sign-up, "Forgot password?" and "Send the link again" answer the same
// "check your email" whatever Supabase says, so a stranger can't learn
// whether an address has an account (security review of #311). That
// includes Supabase's own send limit, which only trips for an address it
// just emailed. Only a real outage (anything else) is shown.
export function answersAsSent(error: ProviderError, step: "signup" | "forgot" | "resend"): boolean {
  if (!error) return true;
  if (authErrorFor(error, step).code === "rate_limited") return true;
  const code = error.code ?? "";
  return code === "user_already_exists" || code === "email_exists" || code === "user_not_found" || code === "email_not_confirmed" || code === "email_address_not_authorized";
}

// What /login and /signup say when a round trip sent someone back with
// ?error= (Google: app/api/auth/callback; email links: app/api/auth/confirm).
export const AUTH_NOTICES: Record<string, string> = {
  google_unavailable: "Google sign-in isn’t switched on yet. Use your email instead.",
  google_failed: "Google didn’t complete the sign-in. Try again, or use your email.",
  link_expired: "That link has expired or was already used. Sign in, or ask for a new link.",
  reset_expired: "That reset link has expired or was already used. Ask for a new one with “Forgot password?”.",
  link_failed: "That link didn’t work. Sign in, or ask for a new one.",
};

export function authNotice(error: unknown): string | null {
  return typeof error === "string" && Object.hasOwn(AUTH_NOTICES, error) ? AUTH_NOTICES[error] : null;
}

// A password change needs fresh proof (security review of #311): the
// session must have been started in the last 15 minutes by something that
// proves the inbox -- a reset link, an emailed code or a confirmation link
// (the "Choose a password" step right after confirming). Otherwise the
// current password is asked for. `amr` is the session JWT's claim, read
// with getClaims(); the string-only form carries no time, so isn't fresh.
export const FRESH_PROOF_SECONDS = 15 * 60;
const FRESH_METHODS = new Set(["recovery", "otp", "magiclink", "email/signup", "invite", "email_change"]);

export function hasFreshInboxProof(amr: unknown, nowSeconds: number, windowSeconds = FRESH_PROOF_SECONDS): boolean {
  if (!Array.isArray(amr)) return false;
  return amr.some((entry) => {
    if (!entry || typeof entry !== "object") return false;
    const { method, timestamp } = entry as { method?: unknown; timestamp?: unknown };
    return typeof method === "string" && FRESH_METHODS.has(method) && typeof timestamp === "number" && timestamp >= nowSeconds - windowSeconds && timestamp <= nowSeconds + 60;
  });
}

// An account with two-step login (a verified authenticator) can only change
// its password from a session that has entered a code: Supabase refuses
// with insufficient_aal otherwise (Bex, 10 Dec 2026: "it wouldnt allow me to
// change my password"). The screen says so and sends them to enter the code
// first, then back; the code is never skipped. `aal` is
// mfa.getAuthenticatorAssuranceLevel()'s answer.
export const SECOND_STEP_NEEDED = "Your account has two-step login. Enter the code from your authenticator app first, then set the password.";

export function secondStepPending(aal: { currentLevel?: string | null; nextLevel?: string | null } | null | undefined): boolean {
  return aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2";
}

// Where to enter the code, and come back to this screen after.
export function secondStepHref(returnTo: string): string {
  return `/admin/verify?next=${encodeURIComponent(returnTo)}`;
}

export const FRESH_PROOF_NEEDED = "For your safety, use “Forgot password?” on the sign-in page to get a reset link first.";

// "a…@example.com": enough to recognise your own address, not to read it.
export function maskEmail(email: string | null | undefined): string {
  const value = (email ?? "").trim();
  const at = value.lastIndexOf("@");
  if (at < 1) return "your account";
  return `${value[0]}…${value.slice(at)}`;
}

// Whether an auth user has proved they own their address (or phone). A
// password sign-up exists before its email is confirmed; until then it is
// nobody's account, so it is never signed in, never a founder and never
// matched to invites or earlier bookings by that address.
export function isVerifiedUser(user: { email?: string | null; phone?: string | null; email_confirmed_at?: string | null; phone_confirmed_at?: string | null; confirmed_at?: string | null } | null | undefined): boolean {
  if (!user) return false;
  if (user.email) return Boolean(user.email_confirmed_at);
  return Boolean(user.phone_confirmed_at ?? user.confirmed_at);
}
