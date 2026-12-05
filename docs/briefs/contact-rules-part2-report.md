# Contact rules, part 2: offers and news consent (4 Dec 2026)

Bex approved the contact rules on 4 Dec. Part 1 (one phone per account, lower-case emails, Google linking) is PR #329. This is part 3 and 4 of that instruction: the promotions opt-in, with no sending tool.

## What it does

- **The question.** "Send me offers and news from PortPass", with two boxes, "By email" and "By text or WhatsApp". Both start unticked. Wording version 1 lives in `lib/promotions.ts`; every stored choice records the version it answered.
- **Where it is asked.** Sign-up (customer and business doors; a customer who ticks texts is asked for a phone), registration (the adult or parent only: any business's form and both Futprep forms, quick and full), and the booking request form. Never on a child's record.
- **What is stored.** `promotion_contacts` holds one row per person (by account, or by email for people without one): email yes/no and when, text yes/no and when, the phone used for texts, and an unsubscribe token. `promotion_consent_events` keeps every change: channel, yes/no, wording version, where (`signup`, `registration`, `booking`, `account`, `unsubscribe`) and when. A form only ever records a yes: an unticked box on a later form never undoes an earlier yes, and someone who never ticks anything is not stored at all. Existing contacts are a no because they have no row.
- **Only a confirmed yes is used.** Anyone can type anyone's email on a booking or registration form, so a yes from a form is stored but not exported or sent to until the person confirms it: at sign-up (after the email code) or by ticking it on My account. A form can add a text number to a contact that has none, never replace one.
- **Changing it.** My account → Contact preferences switches each channel on and off. Texts need a phone on the account.
- **Unsubscribe.** `/unsubscribe?t=<token>` works with no sign-in. Opening the page changes nothing (a mail scanner can't unsubscribe anyone); the button posts. Mail apps' one-click button posts to `/api/promotions/unsubscribe` (RFC 8058).
- **Sending.** There is no sending tool. `lib/promotionEmail.ts` is the only way an offers email may ever go out: it refuses anyone who hasn't said yes and always adds the footer link and the `List-Unsubscribe` and `List-Unsubscribe-Post` headers. Texts are not approved and WhatsApp stays by hand, so nothing sends a text.
- **Export.** Admin → People: "Offers by email: who said yes (CSV)". Email, date, where and wording version. Platform admins only, same-site only, rate limited, and every export is in the audit log.
- **Privacy.** Policy v5 describes the choice, how to change it and how long it is kept.

## Files

- New: `lib/promotions.ts`, `lib/promotions.test.ts`, `lib/promotionEmail.ts`, `db/promotions.ts`, `db/promotions.integration.test.ts`, `app/_components/PromotionChoiceFields.tsx`, `app/account/ContactPreferencesForm.tsx`, `app/api/account/contact-preferences/route.ts`, `app/api/promotions/unsubscribe/route.ts`, `app/unsubscribe/page.tsx`, `app/api/admin/promotions/export/route.ts`, `supabase/migrations/202610280020_promotion_consent.sql`, this report.
- Changed: the booking form and route, both registration forms and routes, Futprep's quick form, the sign-up form and `/api/auth/send`, `lib/auth/bootstrap.ts`, `app/account/page.tsx` and its CSS, `app/admin/people/page.tsx`, `lib/email.ts` (optional headers), `lib/legal.ts` and its test, `app/privacy/page.tsx`, `app/globals.css`, `scripts/screenshots/capture.mjs`, `docs/ops/STATE.md`.

## Migration

`202610280020_promotion_consent.sql`: two new tables, RLS on with a deny policy for browser roles, browser roles revoked. Nothing existing changes. Not applied live: it needs Bex's OK first. It must be applied before this PR merges, after #329's 0019. Before applying, check that `citext` is in the `extensions` schema on the live project.

## Env vars

None.

## Tests

- `npm test`: unit tests pass, including `lib/promotions.test.ts` (unticked is a no, the approved words, the one-click headers, token shape).
- `db/promotions.integration.test.ts` (CI, local stack, TEST addresses and 242-555-01xx numbers only): a no stores nothing; a yes stores channel, time, version and source; a later unticked form doesn't undo it; texts need a phone; emails are lower-case; My account on and off; one-click and page unsubscribe without signing in; a made-up token fails; a promotion email refuses anyone who hasn't said yes; the export lists only current yeses, is logged and refuses cross-site; browser roles can't read or write either table.
- Screenshots: `promos-account-contact-375`, `promos-unsubscribe-375`, `promos-unsubscribe-done-375`, `promos-register-adult-375` in the staff screenshots artifact.

## Open points for Bex

- Google sign-up has no box (it skips our form). Those people can say yes under Contact preferences.
- Privacy is v5 here and also v5 in #311 (password sign-in). Whichever merges second becomes v6.
