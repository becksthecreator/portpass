# Futprep Owners page (PR A): report

**Asked:** HQ for Bex, 16 Dec 2026. Futprep's owners want to see for themselves who is registered per programme and place, who has paid and who owes, and who to expect this week. Bex's instruction: "build it now", read-only, no migration.

## What changed
- **New page `/futprep/staff/owners`**, for the **ceo** and **admin** logins only (`requireFutprepStaff(["ceo", "admin"])`). It is read-only: no form, no button and no client code. Changes are still made on the registration desk and in private sessions.
  - **Place chips:** "All places", then each active place. A chip reloads the page with `?place=<id>`. A programme's place is its `programs.location_id`, and a private session's place is its `location_id`.
  - **Totals:** registered, paid in full, how many owe and the amount outstanding, and private-session requests waiting for an answer.
  - **This week:** Monday to Sunday (Nassau date). Each day's scheduled classes appear with the number expected, and each accepted private session with its time, child, coach and place.
  - **Registered:** one row per programme and live term, giving its place, how many are registered, paid and owing (with the amount), and how many are on trial.
  - **Still to pay:** a child's name, what it's for, the place and the balance, largest first. A private session counts here from the day after it, if it isn't paid in full (today's is usually paid at the session).
- **Links to the page** from the CEO overview and the registration desk headers.
- **Children's details (rule 3):** a child appears by name only. No parent contact, and no health, emergency or pickup detail, reaches the page. The view is built from the desk's list rows (`lib/futprepOwners.ts`), and a test checks that no such field is in its output.

## Files
- `lib/futprepOwners.ts`: the pure view builder.
- `lib/futprepOwners.test.ts`: 9 tests.
- `db/futprepOwners.ts`: maps each programme to its place (read-only).
- `app/futprep/staff/owners/page.tsx`, `owners.css` and `page.test.ts` (3 tests: roles, nothing that writes, no contact or health fields).
- The header links on `app/futprep/staff/ceo/page.tsx` and `app/futprep/staff/admin/page.tsx`.
- `scripts/screenshots/capture.mjs`: four Owners shots, taken last. Before them, one TEST private session is accepted for today on the local stack, so that "This week" has one to show.

## Migrations and env vars
None.

## Not in this PR
**PR B, a partner login limited to one place or programme**, needs a migration and Bex's yes. It is for after the demo. Until then, any ceo or admin login sees every place and picks one with the chips.

## Tests and checks
See the PR and `Tandem\evidence\pr-<n>` for the runs (CI, Staff screenshots, Phase 1) and the shots at 375px and 1440px.
