# Futprep staff sign-in: account name and password, no email: report

Asked by Bex through HQ, 28 Dec 2026: "For now, logins should work with usernames and passwords, without emails." Branch `feat/futprep-staff-password`, tandem job 18.

## What was already true (checked on main 6477746)

- Futprep staff already sign in with an account name and a secret, with no email: `staff_members.account_key` and `pin_hash`; `staff_members.email` is nullable and is only used for reminders and the owner link.
- The digits-only rule was the only thing stopping a real password: `PIN_PATTERN` in `app/futprep/staff-auth.ts` (shared with the Wedding Desk), a second one in `lib/staffInvite.ts`, the change-pin route, and `inputMode="numeric"` / `pattern="\d…"` on the forms.
- `lib/pinHash.ts` (scrypt) hashes any string. The shared sign-in refuses anything over 64 characters before hashing.

## What changed

- `lib/staffPassword.ts` (new, with tests): a new or changed Futprep staff password is 10 to 64 characters of anything typeable (letters, numbers, spaces, symbols), not one character repeated, not the account name, no control characters. No forced mix of character types: a short phrase is fine.
- That rule now applies everywhere a Futprep secret is set: the first (CEO) login, a new account, giving an existing staff row a login, the invite/join form, and change password (`app/futprep/staff-auth.ts`, `lib/staffInvite.ts`, the change-pin, bootstrap-admin and accounts routes).
- Sign-in checks nothing about the shape, so **existing digit PINs keep working** until their owner changes them. A six-digit PIN can't be set as a new password.
- Wording staff see says "password" instead of "PIN": sign-in, first login, change password, join, Staff accounts, the Team page, the header link ("Change password") and the "No password yet" chip. The sign-in page says "password (or your old PIN)". Server messages give the rule in full.
- `lib/staffSignIn.ts` takes the word to use ("PIN" by default, "password" from Futprep's route), so its "wrong" and "locked" messages match each screen.
- The URL `/futprep/staff/change-pin` and the API field name `pin` are unchanged (no links or scripts break).

## Email

No step asks for or needs an email: first login (name, account name, password), Staff accounts (name, account name, role, starting password), join (account name, password, profile), sign-in and change password. A login's email stays optional; it only decides where reminders go and links the owner's PortPass sign-in. The "No email" chip on the Team page is about reminders and is unchanged.

## Limits: still right for passwords?

Yes, kept as they are: scrypt; five wrong tries lock that account name for 15 minutes (counted in the database); 20 tries per address per 15 minutes; 64 characters at most. They were sized for a six-digit PIN (a million guesses), so against a 10-character password they are generous. One thing to know: anyone who knows an account name can lock it for 15 minutes with five wrong tries. That was already true and is unchanged; the lock lifts when the 15 minutes pass.

## Wedding Desk

Its screens and rules are unchanged: it still says "PIN", and its own `PIN_PATTERN` (six digits or more, imported from `app/futprep/staff-auth.ts`) is kept for it. What it inherits: the shared `staffSignIn` gains an optional word parameter (its route doesn't pass one, so it keeps "PIN"), and its sign-in already accepted any string up to 64 characters, as before.

## Migration, env vars

None. `pin_hash` already holds any scrypt hash.

## Live first login

Not created. On live the first login is Futprep's CEO (Alex): the setup form shows only while no Futprep staff login exists, and only to a signed-in PortPass owner, who opens it for Alex to type his own name, account name and password.

## Tests

- `tsc --noEmit` clean; `vitest` 174 files / 1,431 tests passed before the sign-in additions; `lib/staffSignIn.test.ts` now also checks a password and an old PIN both sign in, Futprep says "password" and the Wedding Desk "PIN", and a 64-character password is hashed but a 65-character one never is.
- Integration test PINs moved to TEST passwords (`db/futprepStaffRoles.integration.test.ts`).
- Screenshots (staff-screenshots workflow, throwaway stack, TEST values only, never submitted): `staff-password-signin`, `staff-password-change`, `staff-password-first-login`, each at 375 and 1440.

## Question to answer, not built: parents without an email

Today a parent's email is how they get the confirmation, the payment reference and the link back to their registration. Without one, a parent would need: an account name and password chosen on the register form (a new `parent_logins` table: one migration), a "Sign in" page that opens their registrations, the confirmation and payment reference shown on screen to save or screenshot, and the desk able to reset a parent's password in person. About three small PRs (table and sign-in; register form option; desk reset and return page), plus a decision on how a parent with no email or phone hears about a change.
