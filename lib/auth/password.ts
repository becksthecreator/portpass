// Email + password sign-in (Bex, Dec 2026: "i dont like the 6 digit code").
// Supabase Auth keeps the password, hashed with bcrypt; PortPass never
// stores it, logs it or sends it anywhere but Supabase. Pure, so the rules
// here are unit-tested without Supabase.
//
// Two more checks live in the Supabase dashboard, not here, and are Bex's to
// switch on (Authentication -> Sign In / Providers -> Email): the minimum
// password length there (set it to 10 to match), and "Prevent use of leaked
// passwords" (the HaveIBeenPwned check). Supabase answers a leaked or weak
// password with the code "weak_password", which passwordFailure turns into
// plain words.

export const MIN_PASSWORD_LENGTH = 10;
// bcrypt reads only the first 72 bytes; anything longer is refused rather
// than silently cut.
export const MAX_PASSWORD_LENGTH = 72;

// Null when the password may be used; otherwise what to tell the person.
export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`;
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_LENGTH) return `Use a password of ${MAX_PASSWORD_LENGTH} characters or fewer.`;
  return null;
}

// One answer for a wrong password, an unknown email and an account that has
// no password yet, so the sign-in screen never says whether an email has an
// account.
export const SIGN_IN_FAILED = "That email and password don’t match. Check them and try again, or use Forgot password.";

// The same words whether or not the email has an account (or Supabase was
// even able to send the email): nothing here tells a stranger who is signed
// up.
export const RESET_SENT = "If there’s a PortPass account for that email, a link to set a new password is on its way. Check your spam folder too.";

// Sign-up's answer when Supabase wants the email confirmed first. It is also
// the answer for an email that already has an account, so sign-up does not
// reveal who is signed up either.
export const SIGNUP_CHECK_EMAIL = "Check your email for a link to confirm your account.";

// What Supabase's refusal of a new password means, in plain words.
export function passwordFailure(error: { code?: string | null; message?: string | null }): string | null {
  const code = error.code ?? "";
  if (code === "weak_password") {
    return /pwned|leak|breach/i.test(error.message ?? "")
      ? "That password has turned up in a data breach elsewhere. Choose a different one."
      : `That password is too easy to guess. Use at least ${MIN_PASSWORD_LENGTH} characters, mixing words, numbers or symbols.`;
  }
  if (code === "same_password") return "That’s your current password. Choose a new one.";
  return null;
}
