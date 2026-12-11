# Changing a password on an account with two-step login

10 Dec 2026. Bex, via HQ: "it wouldnt allow me to change my password". He was signed in as the admin, on Edge.

## What was wrong

Bex's account has two-step login: an authenticator code, which every platform admin has.

* Supabase changes such an account's password only from a session that has entered its code (AAL2). Otherwise it refuses with `insufficient_aal`.
* Neither the change screen nor a "Forgot password?" reset link asks for the code. A reset link signs in without it.
* So the change was refused, and the screen said only "We couldn't save the new password. Please try again."
* Live runtime logs, 11 Dec 00:14 UTC, show two refusals: `auth_password_failed {step: 'update', providerCode: 'insufficient_aal'}`.

## What changed

* `lib/auth/password.ts`:
  * `secondStepPending(aal)` is true when the account has an authenticator but this session hasn't entered a code;
  * `secondStepHref(returnTo)` links to `/admin/verify?next=...`;
  * `authErrorFor` turns `insufficient_aal` into "Your account has two-step login. Enter the code from your authenticator app first, then set the password." (code `second_step`).
* `/reset-password` checks the session first. If the code is still to do, it shows "Enter your code first." and an **Enter my code →** button to `/admin/verify`, which comes straight back to the same screen. This covers both doors:
  * the change screen, signed in;
  * a reset link, which lands here signed in without the code.
* `POST /api/auth/password/update` checks the same thing before anything else. It answers `second_step` (403) and changes nothing.
  * If Supabase still refuses with `insufficient_aal`, the answer is the same.
  * The form shows the code step for either answer.
* The code step is never skipped or weakened. The change still needs fresh proof, as before: a reset link, code or confirmation in the last 15 minutes, or the current password.
* After a reset link and the code, the link's 15 minutes still count, so the current password isn't asked for.
* `/admin/verify` is for platform accounts, the only accounts that have an authenticator.

## Tests

* `lib/auth/password.test.ts` covers `secondStepPending`, `secondStepHref`, and `insufficient_aal` → `second_step`.
* `app/api/auth/password/update/route.test.ts`:
  * without the code: 403 `second_step`, and `updateUser` is never called;
  * with the code: the change goes through;
  * Supabase's own `insufficient_aal` still gives `second_step`.
* `npx tsc --noEmit` is clean.
* The Phase 1 run (the "Phase 1 end-to-end run (TEST data)" workflow, on a throwaway database) is in the PR.

## Screenshots

* The new "Enter your code first." card shows only for a session with an authenticator and no code entered. The screenshot fixtures have no TOTP-enrolled TEST account, so there's no screenshot of that card in this PR.
* Every other screen is unchanged.
* On a phone after merge: Bex signs in or opens a reset link → sees the card → enters the code → sets the password.

## Env vars and migrations

None.
