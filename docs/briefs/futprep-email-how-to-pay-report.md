# Futprep: how to pay, in the "registration received" email (report)

**Branch:** `fix/futprep-email-how-to-pay`
**Date:** 29 Nov 2026
**Context:** this is fix F1 from the Futprep shareholder readiness check.

## What it does
- The email a parent gets after registering for a Futprep class used to give the amount and the reference, but not how to pay. It now carries the same "How to pay" lines as the register page's Done screen:
  - **Cash:** Futprep's cash note, and the reference to give.
  - **Bank transfer or online banking:** the bank, the account name, the last four digits of the account, Futprep's own transfer instructions, and the reference.
- The details come from Futprep's payment settings (`organization_payment_settings`) through one shared loader, `db/futprepHowToPay.ts`, so the page and the email can't say different things.
- The email adds "You pay Futprep directly. PortPass never holds your money." There's no card wording (rules 1 and 2).

## Changed files
- `db/futprepHowToPay.ts` (new): the loader, moved out of the register page.
- `app/futprep/register/page.tsx`: uses the shared loader.
- `app/api/futprep/registrations/route.ts`: passes the lines to the email.
- `lib/email.ts`: `sendFutprepRegistrationReceivedEmail` renders them, escaped.
- `lib/email.test.ts`: a new test.
- `docs/ops/STATE.md`.

## Migrations and env vars
None.

## Tests
- `npx vitest run lib/email.test.ts lib/quickRegistration`: 19 passed.
- `npx tsc --noEmit`: clean.
- CI runs the rest, including Futprep's integration tests (rule 9).

## Screenshots
No screen changes. The email's look is covered by the test.

## Second commit: F2, bank details only from the payment settings
- The older five-step form (`/futprep/register?flow=classic`) and the early-access return link now show Futprep's bank details from its payment settings, the same as the quick form and the email:
  - bank and account name;
  - the account's last four digits;
  - Futprep's own transfer instructions.
- With no settings, they tell the parent to ask.
- The private-session "accepted" email does the same.
- `FUTPREP_BANK_DETAILS` (a bank account typed into `app/futprep/config.ts`) is removed, so Futprep can change its details without a code change, and the two forms can't drift apart.
- Unit tests: 1211 passed. `lib/imageProcess.test.ts` can't load `sharp` on this machine; CI runs it. `npx tsc --noEmit` is clean.
