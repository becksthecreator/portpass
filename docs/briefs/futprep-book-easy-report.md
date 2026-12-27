# /futprep/book made easy (11 Dec 2026)

Bex, via HQ: "take out the suggested calendar and put the available dates on the calendar then you can have a time section under that... they can pick the day and then the time", "they should also have the option to add another child", "make signup easier like the video".

## What changed

- **When.** For a coach with open times, the suggested date and time inputs are gone.
  - One month calendar (`SlotCalendar.tsx`). Open days are bold, outlined buttons with a dot; every other day is greyed text that can't be picked. The arrows reach only months that have open times. The first open day is picked for you.
  - A **Times** row under it shows that day's open times as buttons. Booked and blocked times never show: only `available` rows are loaded. The row keeps its height, so nothing jumps.
  - A summary line, e.g. "Mon 14 Dec · 10:00 AM · Coach Bex · 30 min · $35", with the place once under it.
  - A coach with no open times, or "Any available coach", keeps suggest-a-time.
- **`?coach=`.** The picker is replaced by "With Coach Bex" and a "change" link.
- **Required:** your name, phone, email, the child's first name and the child's age. Everything else (focus, notes, place for a suggested time, length when there is no service) sits under one **Add details (optional)**.
  - Email stays required. The reference and the coach's answer (time, place, how to pay) go by email. `parent_email` is `not null`, and every parent message, the account link and the payment reminders use it. Making it optional is a bigger change; it is listed under "Not in this PR".
- **Add another child**, up to three. A first name and an age each, validated by the API (`lib/privateSessionForm.ts`). They are kept as the first line of the request's notes: "Also coming: Sam (7). 2 children in all: the coach confirms the price for two."
  - The service's child count and price are unchanged. The form shows the single price and "The coach confirms the price for two". No price is invented, and no migration was needed: the coach reads notes in the inbox already.
- **Feel**, from the video:
  - Segmented buttons for the length (30 min · $35 | 60 min · $70).
  - Chips for age (3 to 14, plus Other).
  - Every input 16px, so an iPhone never zooms.
  - Every target 44px or more, real buttons with `aria-pressed`.
  - Send directly under the last field, then the pay line and the privacy note.
  - Press and hover states; transitions off for `prefers-reduced-motion`.
- **After sending:** one clear next step, "Register [child] for a class", to `/futprep/register`. The name is not carried in the link, because addresses end up in logs and analytics. The register form asks for a birthday, not an age, so an age can't fill it.
- **Kept:**
  - "Please don't put medical details here".
  - Cash or bank transfer only; no card wording.
  - A coach confirms before anything is booked: the slot is still only marked booked when a coach accepts.

## Files

- `app/futprep/coaches/PrivateSessionBooking.tsx`
- `app/futprep/coaches/SlotCalendar.tsx` (new)
- `app/futprep/coaches/booking-easy.css` (new)
- `lib/privateSessionForm.ts` (new) and `lib/privateSessionForm.test.ts` (new)
- `app/api/futprep/private-sessions/route.ts` and `route.test.ts`
- `scripts/screenshots/seed-staff-fixture.ts`: a TEST coach, Kai, with open times like Coach Bex's on production.
- `scripts/screenshots/capture.mjs`: `book-easy-390`, `-1440`, `-time-390`, `-more-390`, `-sent-390`, `-any-coach-390`.
- `docs/ops/STATE.md` and this report.

Migrations: none. Env vars: none.

## Tests

- `npx vitest run lib/privateSessionForm.test.ts app/api/futprep/private-sessions`: 21 passed.
- The full unit suite.
- `npx tsc --noEmit`: clean.
- Screenshots: the Staff screenshots workflow, run by hand on this branch (throwaway database, TEST data).

## Not in this PR

- An optional email (needs `parent_email` nullable and every parent message to skip a missing address).
- Carrying the child's name into the register form (it could go through the browser's session storage, never the URL).
- The same form pattern on the class register flow: a separate PR.
