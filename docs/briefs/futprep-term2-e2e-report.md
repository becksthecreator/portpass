# Futprep Term 2 registration, end to end — report

Bex asked for it via HQ on 11 Dec 2026. Tests and a workflow only: no app code, no migration, no env var.

## What it does

`scripts/e2e/futprep-term2.mjs` runs in the workflow "Futprep Term 2 registration, end to end (TEST data)". It uses a throwaway local Supabase stack, the same setup as the staff screenshots. It refuses any address that is not localhost, so it can never touch a preview or production.

Setup:
- Lil Kickers and Kickers each get a Term 2 (9 Jan – 13 Mar 2027).
- Futprep gets TEST bank details.
- Everything is put back at the end, including this run's Messages log lines.

The checks, photographed at 375px:

- **A.** On /futprep/register, picking Kickers after a Lil Kickers link moves the address, the tab title and the header to Kickers. On main this fails until #355 merges.
- **1.** The Done screen shows the reference and Futprep's bank details, and no card wording.
- **2a.** The parent's confirmation email is sent. It appears in the Messages log for the parent's `@test.portpass.local` address as "skipped: a test address, never emailed".
  - An `@example.com` address is refused before the log is written, which is why the first run failed. The app was not at fault.
- **2b.** The desk's new-registration email goes to exactly the right addresses. The test works them out with the app's own rule:
  - Futprep's owners, plus its active admin, admin_registrar and CEO logins with an email.
  - PortPass's founders only when there are none.
- **3a–c.** The registration is pending and unpaid on Kickers Term 2. The test-desk login sees the child on the staff list and can mark it paid.
- **4.** Setup adds a TEST admin login with an email, then sends a second registration. Its desk email must go to Futprep's team, that admin included, and not to the founders.

All test people are fictional: `test-delete-*@test.portpass.local` addresses and phones 242-555-0177/0178. Nothing is emailed, because the app never sends to `@test.portpass.local`.

## When it runs

- By hand (workflow_dispatch).
- On a PR to main that changes the script, the workflow, the register page, the registrations API, the desk-email recipients or the register address helper.

## Results so far

Runs on test branches before this PR (checks A–3c; check 4 is new here):
- main: 6/7. Only A fails.
- #355: 7/7.

Screenshots are in the shared notes folder under `futprep-term2-e2e/`.

## Files

- `scripts/e2e/futprep-term2.mjs` (new)
- `.github/workflows/futprep-term2-e2e.yml` (new)
- `docs/ops/STATE.md` and this report.
