# Futprep staff invite links

10 Dec 2026. Bex, via HQ: "they can come on the site once they get a link and make their coaches profile".

Security & QA read and approved the design before any code was written, with two required changes, D1 and D2. Both are built here. HQ chose a 48-hour link.

## What it does

* **Making an invite:** Staff → Accounts → "Invite a coach". Only Futprep's CEO and admin logins can do it; the PortPass owner is refused, as with logins and PINs.
  * Enter the person's name and pick Coach or Helper. It can never be admin or CEO.
  * The link is shown once, with a Copy button, and is passed on by hand to that one person. Nothing is emailed or messaged.
  * It works once, for 48 hours, and any open invite can be revoked.
  * At most 10 invites can be open at once, counted under a lock.
* **Opening the link:** `/futprep/staff/join#<token>`. The person:
  * writes their name as parents see it, a title and up to 600 characters about themselves;
  * chooses an account name;
  * sets a PIN (6–12 digits) twice.

  There is no photo on this form; an admin adds it on Team profiles, as today.
* **What joining makes, in one database transaction (`use_staff_invite`):**
  * the link is spent;
  * a login, **switched off**, with no medical view, not the owner, not bookable;
  * a **hidden** coach profile linked to it.
  * If anything fails, the whole thing rolls back and the link stays unused.
* **Approving:** Staff → Accounts, and Team profiles, list "Waiting for approval". The approver is asked to check with the person, face to face or on a call, that it's them.
  * Approve switches the login on and makes the profile public, in one step (`decide_staff_invite`). The PortPass owner can't approve.
  * Reject keeps both off.

## Security & QA's conditions

* **D1, the token is never in a path:**
  * The link puts it after "#", which no browser sends to a server, to analytics or in a Referer.
  * The page reads it, clears it from the address bar with `history.replaceState`, and sends it only in POST bodies to `/api/futprep/staff/join`.
  * Only its sha256 is stored. The page is also `noindex` and `no-referrer`, and `/futprep/staff/*` was already left out of analytics (`lib/analyticsRedact.ts`).
* **D2, no working login before approval:** the login is made switched off. It only comes on in the same Approve step that makes the profile public.
* **Account names:** a taken account name is only reported after the link has been checked. Without a working link, every answer is "This link has expired or was already used".
* **Text:** name, title and bio are capped and cleaned on the server. Control, zero-width and direction characters are removed (`cleanText`), and React escapes the text when it's shown.
* **Limits:** 10 tries per IP and 5 per link every 10 minutes. The token's 144 bits are the real protection.
* **No token, PIN or body in any log.** The audit lines record:
  * an invite made or revoked (who, which invite);
  * a link used (which login, switched off);
  * an invite approved or rejected (who).
* **Purge:** an invite is deleted 30 days after it expires unused, is revoked or is decided. One still waiting for a decision stays. The job runs nightly at 08:25 UTC and writes a count to `audit_log`.

## Migration

`202610280027_staff_invites.sql` (**not applied**):

* the table, with RLS on, everything revoked from browser roles, and a restrictive deny policy;
* four security-definer functions (`create_staff_invite`, `use_staff_invite`, `decide_staff_invite`, `purge_old_staff_invites`), executable by the server only;
* the pg_cron job.

It's numbered after #346's 0026. Until it's applied, the Accounts and Team pages open with empty invite lists.

## Tests

* `lib/staffInvite.test.ts`:
  * tokens are 144 bits and only hashed;
  * the link puts the token after "#", with no query;
  * the role is coach or helper only;
  * the join form's fields, PIN rules and text cleaning.
* `app/api/futprep/staff/join/route.test.ts`:
  * another site is refused;
  * every bad link gets the same answer;
  * the link is checked before anything else, so a taken account name stays unknown;
  * a role in the body is refused;
  * only the known fields reach the database.
* `app/api/futprep/staff/invites/route.test.ts`:
  * CEO and admin logins only;
  * the owner can't make or approve one;
  * admin and CEO roles are refused;
  * the link format;
  * approve and reject go through the one decision step.
* `db/staffInvites.integration.test.ts` (CI, local stack):
  * a link works once;
  * the login is off and the profile hidden until approved, then both come on;
  * reject keeps them off;
  * a taken account name leaves the link unused;
  * two people using one link at once get one login;
  * revoke works;
  * browser roles can't read, write or call the functions;
  * the 10-invite cap.
* `npx tsc --noEmit` is clean.
* Screenshots (Staff screenshots, TEST data, 375px):
  * `staff-invites-accounts-375`;
  * `staff-invites-team-375`;
  * `staff-join-form-375`;
  * `staff-join-expired-375`.
* The two join shots timed out in the first Staff run (48688615855). The form never read the reply to its "check" request, so the browser kept that request open and the page never went quiet. The form now reads the reply. The expired shot is now its own page load (`?shot=expired`), and both shots wait for the screen with the answer. Checked on a local production build: both pages settle in under a second.

## Before it's used

* Futprep has no staff logins live yet. Alex's CEO login has to exist first, made with the one-time setup.
* After merge, a phone check: make an invite, open it on another phone, join, approve, sign in.

## Not in this PR

Coach photos uploaded by admins still go straight to the public `org-assets` bucket. This was flagged by Security as pre-existing and low risk, for a later look.

## Env vars

None.
