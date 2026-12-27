# Private sessions PR 1: coaches post their own open times (16 Dec 2026)

This is PR 1 of the four private-session PRs that HQ approved for Bex: open times, then the inbox cards, the emails, and the Futprep page. Until now, a coach's times came from one weekly form on the inbox page: one day, one start and end time, a number of weeks. Bex wanted coaches to set their own times quickly from a phone.

## What changed

- **/futprep/staff/my-times** is a new page for a signed-in coach. It is linked from the coach dashboard, the private-sessions inbox and My days.
  - **Days** chips, Mon to Sun. The coach's working days from My days are already picked.
  - **Start times** chips, on the hour from 7:00 AM to 7:00 PM. Each open time is an hour long. The parent still picks 30 or 60 minutes when booking.
  - **From** and **Until** dates. They default to today and four weeks on. Both must fall within 12 weeks of today, so every saved time shows under "Your times". Parents see 30 days ahead.
  - **Skip dates:** every date the choice covers shows as a chip. Tapping one skips it.
  - **Place:** one of Futprep's private-session places, or "To be agreed with the parent". This phone remembers the last place chosen (HQ: "remember the last place used" is enough). No new column was needed.
  - **A live count**, e.g. "8 open times: 4 days × 2 times". The button reads "Add 8 open times". One save makes at most 200.
  - **Your times:** the coach's times for the next 12 weeks, by day, in clock order. Tapping an open time blocks it, and tapping a blocked time opens it again.
    - **Booked** times are locked ("ask the desk to move it").
    - Past times are left alone.
    - A time closed by a day away opens again only with the day, on My days.
- **Days away are skipped.** A date the coach is away shows as "away" in the date chips, is left out of the count, and gets no open times. The server skips it too. Times already posted are left as they were.
- **The coach always comes from the login**, never from the request, as on My days. `/api/futprep/staff/my-times`:
  - `POST` adds times. It refuses a coach id in the body, helpers, and a login with no linked coach profile. The place must be one of Futprep's by id; free text is not taken.
  - `PATCH` blocks or opens one of the coach's own times. The update runs only from the state just read, so a time booked in the meantime stays booked.
- **Plan note:** the plan said to extend `addWeeklyCoachSlots` with skip dates and an end date. Instead, the new page has its own `addMyOpenTimes` (`db/coachOpenTimes.ts`), which also takes several days and times at once. The old weekly form on the inbox page and its route are unchanged.

## After review (16 Dec 2026)

- **Codex 1:** the page's count left days away out, but the server applied the 200 cap before leaving them out. A choice the page showed as 200 could be refused. The server now leaves the coach's days away out first (`readOpenTimesChoice(body, today, away)`), as the page does. Regression tests are in `lib/openTimes.test.ts` and the route test.
- **Codex 2:** From could start beyond 12 weeks, past what "Your times" lists, so saved times wouldn't show. Until must now be within 12 weeks of today, both on the page (the date inputs' `max`) and on the server. "Your times" lists exactly that window. Regression tests as above.
- **Security nit:** tapping a time now checks the coach profile is Futprep's and active, as adding does.
- Not changed: a coach can reopen a time the desk blocked. That is a question for Bex, sent through HQ.

## Branching

This branch comes from main `d27f95e` and does not touch any file in #365 (`feat/futprep-coaches-calendar`) except `docs/ops/STATE.md` and `scripts/screenshots/capture.mjs`. In those two files the two PRs change different lines (separate STATE rows, separate capture entries), so **either PR can merge first**, and the second one rebases cleanly.

## Files

- `lib/openTimes.ts` (new): the chips, `openTimeDates`, `endTimeFor`, `readOpenTimesChoice` (checks a choice) and `bySlotTime` (clock order). Pure, so the live count and the API agree.
- `db/coachOpenTimes.ts` (new): `listMyOpenTimes`, `addMyOpenTimes`, `setMyOpenTimeBlocked`.
- `app/api/futprep/staff/my-times/route.ts` (new): `POST`, `PATCH`.
- `app/futprep/staff/my-times/page.tsx`, `MyTimesManager.tsx`, `my-times.css` (new).
- `app/futprep/staff/coach/page.tsx`, `my-days/page.tsx`, `private-sessions/page.tsx`: a "My times" link.
- Tests: `lib/openTimes.test.ts`, `app/api/futprep/staff/my-times/route.test.ts`.
- `scripts/screenshots/capture.mjs`: `my-times-pick-390`, `my-times-added-390`, `my-times-1440` (TEST coach login).

## Migrations, env vars

None. `coach_availability` already has every column used. No env var.

## Tests

- `npx vitest run lib/openTimes.test.ts app/api/futprep/staff`: 79 passed (the new ones and the existing staff route tests).
- `npx tsc --noEmit`: clean.
- On the PR: CI, Staff screenshots, Phase 1, Term 2 e2e.

## Not in this PR

- The inbox cards (PR 2), the emails (PR 3), the Futprep page (PR 4).
- Half-hour start times. Say if coaches need them and I'll add the chips.
