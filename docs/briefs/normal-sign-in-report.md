# Normal sign-in: report

Branch `feat/normal-sign-in`, PR #311. Plan approved by Bex via HQ (29 Nov). The second commit adds the security review's fixes:
* nobody chooses a password before proving they own the inbox;
* passwords are off entirely while auto-confirm is on;
* a password change needs fresh proof;
* login CSRF is closed;
* no account enumeration.

## What changed

* **One door.** `/login` is "Sign in to PortPass." with:
  * email and password, and "Forgot password?";
  * "Email me a sign-in code instead";
  * Continue with Google (when it's on);
  * "New here? Create an account", which switches the same card to sign-up in place (the address bar follows: `/signup`).

  `/signup` still works as a URL. `?as=`, `?email=`, `?name=`, `?next=` and `?utm_source=` still prefill and ride with the new account.
* **Sign-up asks for name and email only.** The account is made with a random password generated on the server (32 random bytes, never stored, logged or returned), and Supabase emails the confirmation link. The next screen says: "We've sent a link to <email>. Open it to confirm it's you, then choose your password." It has "Send the link again" (rate-limited).
* **The link opens `/confirm`** ("Confirm it's you." with a Continue button). Opening it uses nothing up. Continue POSTs the link to `/api/auth/confirm`, which proves it, replaces the password (see Security), signs them in, and sends a password sign-up to **"Choose a password for your account"** (`/reset-password?new=1&next=…`). After that they land on `/welcome` (or their `?next=`, or the place `?as=` asked for).
* **Sign in with a password**: a wrong password and an unknown address read the same, with "Reset it". Rate-limited per IP (20 per 10 min) and per IP and email together (10 per 10 min), so a stranger's guesses from elsewhere can't lock someone out.
* **Forgot password** → the email link → `/confirm` → "Choose a new password." The reply never says whether the address has an account.
* **The code stays** as the fallback ("Email me a sign-in code instead", the same `/api/auth/send` and `/api/auth/verify`).
* **"Which one are you?"** comes after the account exists: on `/welcome`, once, for a new account with no `?as=` or `?next=`.
* **Password rules**, applied on "Choose a password" and on a reset: at least 10 characters, not one character repeated, not the email or its name part, at most 72. Supabase's `weak_password` (including the leaked-password check) is mapped to plain copy.

## Security

* **No pre-account takeover**, even against sign-ups made straight through Supabase's API with a password of the maker's choosing. `lib/auth/firstConfirmation.ts` runs wherever a session first appears for an account: `/api/auth/confirm` (link), `/api/auth/verify` (6-digit code) and `/api/auth/callback` (Google). It runs before `bootstrapUser` and before the session is handed back:
  * **Which accounts:** any account with an `email` identity that the server hasn't stamped yet.
  * **What it does:** it sets a new random password with the admin client and stamps `app_metadata.pp_password_rotated_at`, which only the service role can write. Then it ends every other session (`auth.admin.signOut(token, "others")`).
  * **If an admin call fails:** the request signs out and asks them to try again.
  * **Password sign-in** refuses an account without the stamp: "For your safety, set a new password with 'Forgot password?' first, or sign in with a code."
* **Passwords are off while auto-confirm is on.** `lib/auth/settings.ts` reads Supabase's public `mailer_autoconfirm`. When it is true, sign-up, sign-in and forgot-password with a password all answer 503, and `/login` and `/signup` show the code form only. Production has "Confirm email" on today (`mailer_autoconfirm` false), but the code doesn't depend on that.
* **A password change needs fresh proof.** `/api/auth/password/update` accepts a change only in two cases:
  * the session's `amr` (read with `getClaims()`) shows a reset link, code or confirmation link from the last 15 minutes;
  * or the current password is given, checked on a separate client that leaves this session's cookies alone.

  Otherwise it answers 403: "For your safety, sign in again with a code or reset link first." `/reset-password` asks for the current password when the session isn't fresh.
* **Login CSRF.**
  * `GET /api/auth/confirm` never signs anyone in from a `token_hash`: it redirects to the `/confirm` page. The default template's `?code=` (PKCE) only works in the browser that asked, so it can't be planted on someone else.
  * The POST proves the link on a client that keeps no cookies.
  * If anyone is already signed in, it refuses before the link is used: "You're signed in as t…@example.com. Sign out first, then open the link again."
  * Every `/api/auth/*` POST (`send`, `verify`, `signout`, `confirm`, `password/*`) goes through `lib/auth/sameOrigin.ts`. It needs `Content-Type: application/json` (sign-out excepted, which has no body), `Sec-Fetch-Site` same-origin or none (or absent), and `Origin`, if present, equal to the site's own.
* **No account enumeration.** Sign-up, forgot and resend answer `{ ok: true }` whatever Supabase says, including its own send limit (`answersAsSent`). Only a real outage is shown, and only our own limiter shows a countdown.
* **Google callback** now has the same `isVerifiedUser` check and sign-out as the other routes.
* **platform_owner only for a verified email.** Invites and earlier bookings are claimed by address only then too. `getSession()` treats an unconfirmed user as signed out.
* The guard test covers `app/api/auth/password`: four routes are public with the pragma, and `update` is guarded.
* Futprep and Wedding Desk PIN logins and the admin TOTP step are not touched.

## Files

New:
* `app/_components/auth/AuthForm.tsx`
* `app/confirm/page.tsx`, `app/confirm/ConfirmButton.tsx`
* `app/api/auth/confirm/route.ts`
* `app/api/auth/password/{signup,signin,forgot,resend,update}/route.ts`
* `app/reset-password/{page,ResetPasswordForm}.tsx`
* `app/welcome/page.tsx`
* `lib/auth/{password,passwordRoute,settings,firstConfirmation,sameOrigin}.ts`
* tests: `lib/auth/{password,bootstrap,routing,firstConfirmation,sameOrigin}.test.ts`

Changed:
* `app/login/page.tsx`, `app/signup/page.tsx`
* `app/_components/auth/OtpForm.tsx`
* `app/api/auth/{verify,callback,send,signout}/route.ts`
* `lib/auth/{bootstrap,session,routing,server}.ts`
* `lib/auth/guards.static.test.ts`
* `app/globals.css`

No migration. No new env vars (the admin calls use the existing `SUPABASE_SECRET_KEY`).

## Tests

* `npx tsc --noEmit`: clean.
* `npx vitest run`: 142 files and 1263 tests pass. `lib/imageProcess.test.ts` can't load `sharp` on this Windows machine, as before. The new tests cover:
  * the password rules, error mapping and notices;
  * the auto-confirm check;
  * the bootstrap verified-email rule;
  * first-arrival routing and the "Choose a password" step;
  * the rotation decision and the helper (stamps, ends other sessions, fails closed);
  * the cross-site helper;
  * `amr` freshness;
  * the enumeration-safe answers.
* **Checked at 375px** on a local dev server, with a stand-in for Supabase (nothing real, nothing sent):
  * sign in;
  * sign-up with a prefill, with no password field;
  * the new "check your email" copy;
  * `/confirm`'s "Confirm it's you." and the error after a used link;
  * `GET /api/auth/confirm?token_hash=…` redirecting to `/confirm`;
  * the signed-out "Choose a password" page.

  There was no horizontal scroll. Locally, a `text/plain` POST and a foreign `Origin` were both refused with 403, and forgot answered `{ ok: true }`.
* **Not covered locally:** the signed-in "Choose a password for your account" form, `/welcome` while signed in, and the real email round trips. They need a preview.
* The e2e scripts sign in through `/api/auth/send` and `/api/auth/verify` with JSON from the page, so they pass the same-origin check. A first verify there now also rotates and stamps, using the local stack's service key.

## Supabase dashboard steps (Bex)

The PR body has these with the exact text to paste. "Confirm email" is already on in production.
1. The two email templates (links to `/confirm?token_hash=…`).
2. Minimum password length 10, and the leaked-password check.
3. Rate Limits.
4. The "Password changed" notification.
5. The redirect URLs.

## Left open / notes

* The settings answer is cached for 5 minutes, so flipping "Confirm email" takes up to 5 minutes to show.
* The in-memory rate limits can be bypassed through Supabase's own `/auth/v1/token`. Supabase's rate limits and the leaked-password check are the real brute-force control, hence the dashboard steps.
* A stranger who pre-registers an address can still set the name and the `?as=`/`?next=` tags on that unconfirmed account (`user_metadata`). The owner's first sign-in uses them (profile name, first landing). There is no access and no password. The name can be changed on My account.

## End-to-end run in CI (4 Dec, instead of a phone check)

* The workflow "Normal sign-in end to end (TEST data)" (`.github/workflows/password-signin-e2e.yml`) runs `scripts/e2e/password-signin.mjs` at 375px. It runs against a throwaway local Supabase stack, and every email goes to its mail catcher. No production data is used and nothing is sent.
* The local stack uses production's templates (`supabase/templates/`, set in `supabase/config.toml`), so the links follow the same `/confirm?token_hash=…` path. It also has the same 10-character minimum and secure password change. The job turns on sign-ups and "Confirm email" for its own run only.
* It covers: sign up, the Confirm signup email, Choose a password, /welcome, sign out, a wrong password, sign in, then an existing account with no password using Forgot password, the reset email, a new password and sign-in, and the "Password changed" email. Screenshots of every step and every email are in the `password-signin` artifact.
* The local "Password changed" email uses a short PortPass wording. Production uses Supabase's own.
