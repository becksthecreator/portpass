# Private session requests reach the founders (11 Dec 2026)

Bex, via HQ: "Until we set up Alex's part have the request just come to the futprep dashboard that even me the main admin can see."

## What was there already

- The Futprep staff inbox, `/futprep/staff/private-sessions`, already lets a signed-in PortPass platform owner in. `currentFutprepStaffRole` treats a platform owner with the authenticator (aal2) and an open 12-hour admin window as the CEO, audit-logged (`app/futprep/staff-auth.ts`, `resolveFutprepOwner`). From there they accept, decline or refer, as the CEO would. No staff rule changed for anyone.
- `/admin/bookings` also lists private session requests (read-only).

## What was missing

A new request emailed the parent and nobody else. Futprep (organisation 1) has no `org_owner`, no active staff logins, and Coach Bex's profile (coach 3) has no staff account, so no coach, owner, admin or CEO address existed. (Checked read-only on production: counts only.)

## The change

- `db/privateSessionNotices.ts`: `staffRecipients(team, told, founders)`. When the business has no owner, admin or CEO with an address and no coach was told, the staff email goes to PortPass's founders (`PLATFORM_OWNER_EMAILS`), each once. It is the same rule as the new-registration email. Once Futprep has an owner or an admin/CEO login with an email, they get it instead.
- The email links to `/futprep/staff/private-sessions`.
- The "(no owner on file)" line in the Messages log is now written only when nobody was told. When the team is empty but the chosen coach was emailed, someone heard, so no line is logged (Security's note 1).
- `db/privateSessionNotices.test.ts`: 4 tests.

## How Bex answers a request today

1. Sign in on portpassbahamas.com.
2. Open `/admin` and enter the authenticator code. This opens the 12-hour admin window.
3. Open https://portpassbahamas.com/futprep/staff/private-sessions, then Accept, Decline or Refer.

## Changed files

`db/privateSessionNotices.ts`, `db/privateSessionNotices.test.ts`, `docs/ops/STATE.md`, this report.

- Migrations: none.
- Env vars: none new (`PLATFORM_OWNER_EMAILS` exists).
- Tests: `npx vitest run db/privateSessionNotices.test.ts db/futprepRegistrationNotices.test.ts` passed (9), and `npx tsc --noEmit` was clean.
- Screenshots: no screen changed.
