# Coaches page: one booking form, next open time on each card (12 Dec 2026)

Bex, via HQ: "these need to go and be organized in the calendar format and choose a time format for what is available. fix this". The live coaches page still opened the old drawer, with each open time as a tall radio row ("10:00 AM–10:30 AM · Lyford Cay").

## What changed

- **One booking form everywhere.** The drawers on `/futprep/coaches` are gone. Every Book button is a link to `/futprep/book` (built in #359): the month calendar of open days, then that day's times.
  - A coach's card links to `/futprep/book?coach=<slug>`, so the picker is already set to that coach.
  - The party button links to `/futprep/book?coach=<slug>&service=<party slug>`.
  - The hero and the note at the foot link to `/futprep/book` with no coach.
  - `/futprep/book` is now the only page that renders `PrivateSessionBooking`. A test checks the coaches page no longer imports it.
- **Times show the start only.** This came with #359: the Times row shows "10:00 AM", the length is picked once (30 min · $35 | 60 min · $70), and the place shows once, under the summary.
- **Each card shows the next open time.**
  - With open times: "Next: Mon 14 Dec, 10:00 AM", then "9 open times · Mon, Wed, Fri", then the prices. Button: "Pick a time →".
  - With working days but no times: the days and "suggest a time". Button: "Request a time →".
  - With neither: "Times coming soon. You can still request a time." Button: "Request a time →".
  - Only `available` slots from today on are counted; booked and blocked ones never show.
- **Times in clock order.** Slot times are stored as text ("10:00 AM"), and the database sorted them as text, so a day could read "10:00 AM, 4:00 PM, 9:00 AM" and a card's "Next" could name the wrong time. `byDateAndTime` in `lib/privateSessionForm.ts` sorts by the clock; the form's Times row and the cards use it. Found while building this; it was live in #359's form too.
- **The card's "Availability" label** was set in Georgia by `globals.css` (already on main), the only serif on the page. It is now a small uppercase label in the page's own type (HQ, 16 Dec).
- **Kept:** cash or bank transfer only; a coach confirms before anything is booked.

## Files

- `app/futprep/coaches/page.tsx`: links in place of drawers; the next-time line, count and prices on each card. The page no longer loads places or blocked dates, which only the drawer used.
- `app/futprep/coaches/booking-days.css`: the card lines and link buttons (44px tall).
- `lib/privateSessionForm.ts`: `startMinutes` and `byDateAndTime`.
- `app/futprep/coaches/PrivateSessionBooking.tsx`: the coach's slots sorted by date and clock time.
- `lib/privateSessionForm.test.ts`: a test that the coaches page links to the one form, and one for clock order.
- `scripts/screenshots/capture.mjs`: `coaches-cards-390`, `coaches-cards-1440`, `coaches-book-from-card-390` (TEST Coach Kai's card, and the form it opens).

## Migrations, env vars

None. No env var.

## Tests

- `npx vitest run lib/privateSessionForm.test.ts`: with the private-session tests, 32 passed.
- `npx tsc --noEmit`: clean.
- CI, the Staff screenshots, Phase 1 and the Term 2 e2e on the PR.

## Not in this PR

- FutprepMatchday prices and next time (PR 4 of the private-session plan).
- Coaches posting their own open times (PR 1).
