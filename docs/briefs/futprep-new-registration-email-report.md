# Futprep: an email to the desk for every new registration — report

Bex said yes on 10 Dec 2026, via HQ. Before this, nobody at Futprep was told about a new registration: only the parent got an email. Futprep has no owner and no staff logins yet, so a registration could sit unseen.

## What it does

- On every new Futprep registration (a place, a waitlist place or a free taster), the desk gets one email: "New registration · {reference} · {programme} · {term}".
- **Who gets it:** Futprep's owners plus its active admin and CEO logins that have an email. This is the same list a private-session request uses (`ownerAndAdminEmails`). While that list is empty, or can't be read, the email goes to PortPass's founders (`PLATFORM_OWNER_EMAILS`) instead, once each. If there is no one at all, there is one "skipped" line in Messages.
- **What it says:** the child's **first name**, the programme, the term, the reference, and a button to `/futprep/staff/admin`. Nothing else:
  - no health, allergy, medication or emergency field (rule 3);
  - no birthday;
  - no parent email or phone.
  The parent's details and payment stay behind the staff sign-in.
- It is sent from Futprep's sender, like the other Futprep emails (`FUTPREP_FROM_EMAIL`). It is sent after the response, so it never slows or fails the registration. Each send is a line in the Messages log, template `futprep_registration_new_staff`.
- Addresses that are never emailed stay never emailed (`lib/email.ts`).

## Files

- `lib/futprepRegistrationNotice.ts` (new): the subject and body; pure.
- `db/futprepRegistrationNotices.ts` (new): the recipients, the founders fallback, sending and logging.
- `app/api/futprep/registrations/route.ts`: one `afterResponse` call after a registration is made.
- `lib/futprepRegistrationNotice.test.ts` and `db/futprepRegistrationNotices.test.ts` (new).
- `docs/ops/STATE.md` and this report.

No migration. No new env var: it uses `PLATFORM_OWNER_EMAILS`, `FUTPREP_FROM_EMAIL` and `RESEND_API_KEY`, all already set.

## Tests

- New unit tests (9) cover:
  - the subject for a place, a waitlist place and a taster;
  - first name only;
  - escaping;
  - no health, birthday or contact words in the body;
  - team recipients when there are any, with the founders left out;
  - the founders fallback, de-duplicated and trimmed;
  - the fallback when the team lookup fails;
  - one skipped log line when there is no one;
  - that it never throws.
- `npx tsc --noEmit` is clean.
- Full unit suite: 158 files, 1334 tests pass.
- CI's TEST runs send nothing: the workflows set no Resend key, and their founder addresses are `@test.portpass.local`, which is never emailed.

## Screens

None: this is an email only. No screen changes.
