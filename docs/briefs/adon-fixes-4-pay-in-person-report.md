# Adon's fixes, PR 4: Pay in person (8 Dec 2026)

Fix 8 from Adon's list, approved by Bex: in business setup, cash shouldn't be the main payment choice.

## What changed

- The Get paid step (setup wizard step 5, and Payments -> Settings, the same form) now lists: **Bank transfer**, then **Card** (greyed out: "Not available yet: coming with a licensed partner"), then **Pay in person** last. It used to start with "Cash".
- "Cash" is "Pay in person" in that form, with the hint "Customers pay you in cash, face to face", and its details box is headed "Pay in person".
- Nothing says or implies that card payments work (rule 2); the payments flag stays off.
- Unchanged: the stored method (`cash`), what customers see on a payment request, and Futprep's own forms (rule 9: "Pay your Futprep coach in person" already says it plainly).

## Files

`app/_components/payments/PaymentSettingsForm.tsx`, new `app/_components/payments/PaymentSettingsForm.test.ts`, this report, `docs/ops/STATE.md`.

## Migrations and env vars

None.

## Tests

- `PaymentSettingsForm.test.ts` (server render): the order is Bank transfer, Card, Pay in person; "Cash" never appears as a label; the card row says it isn't available.
- `npx tsc --noEmit` clean; `npm test` passes (repoFiles.static timed out in the full run and passes alone, as before).
- Screenshot: the payments screenshots job already shoots this step at 375px (`brief18-get-paid-step-375`, and `brief17-settings-375`), and runs for this file.
