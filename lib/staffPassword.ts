// Futprep staff sign in with an account name and a password, no email
// (Bex via HQ, 28 Dec 2026). A new or changed password is 10 to 64
// characters of anything typeable (letters, digits, spaces, symbols), not
// one character repeated and not the account name. Older digit PINs are
// never re-checked against this: they keep signing in until their owner
// changes them. 64 is the most the shared sign-in hashes (lib/staffSignIn).

export const STAFF_PASSWORD_MIN = 10;
export const STAFF_PASSWORD_MAX = 64;

export type StaffPasswordProblem = "length" | "repeated" | "account_name" | "characters";

export function staffPasswordProblem(password: string, accountKey = ""): StaffPasswordProblem | null {
  const length = [...password].length;
  if (length < STAFF_PASSWORD_MIN || length > STAFF_PASSWORD_MAX) return "length";
  if (/[\u0000-\u001F\u007F]/.test(password)) return "characters";
  if (new Set(password).size === 1) return "repeated";
  const key = accountKey.trim().toLowerCase();
  if (key && password.trim().toLowerCase() === key) return "account_name";
  return null;
}

export function isValidStaffPassword(password: string, accountKey = ""): boolean {
  return staffPasswordProblem(password, accountKey) === null;
}

export const STAFF_PASSWORD_RULE = `Password: at least ${STAFF_PASSWORD_MIN} characters (letters, numbers, spaces or symbols), not one character repeated, and not your account name.`;
