# Futprep's page: Meridian Futsal's waitlist card, and Alex's title

10 Dec 2026. Bex, via HQ, after look B (#345):

* Meridian Futsal runs Tuesdays and Thursdays, 3:45–4:30 PM, at Meridian School. It should be on the page. Its ages, price and capacity are not confirmed, so it gets a waitlist card that shows the days and time.
* Alex's title, exactly: "Head Coach of the Bahamas U14 Boys National Team". The University of The Bahamas and USA Soccer parts are not confirmed and are left out.

A follow-up to #345, stacked on it, so #345's clear stands.

## What changed

**Waitlist cards** (`lib/futprepMatchday.ts` `waitlistCards`, `db/programmeInterest.ts`, `FutprepMatchday.tsx`):

* Migration `202610280026_waitlist_card_switches.sql` (**not applied**) adds two switches to `programs`:
  * `waitlist_show_ages`, on by default;
  * `waitlist_show_schedule`, off by default.
* With the defaults, a card is as #345 made it: the name, the ages, and "Coming soon. Days, times, place and price are not confirmed yet." Juniors and the Fundamentals groups keep that card.
* With `waitlist_show_schedule` on, the card shows When and Where from the programme's row ("Tuesdays and Thursdays, 3:45–4:30 PM", "Meridian School"), then "Coming soon. The price is not confirmed yet."
* With `waitlist_show_ages` off, no ages are shown. `age_min` and `age_max` can't be empty, so Meridian's row needs placeholder ages. This switch keeps them off the page.
* Neither switch makes a programme registrable; `is_public` stays the only switch.

**A note on the card** (12 Dec, Bex via HQ): `programs.waitlist_note` (0026), one line of up to 120 characters, shown under the programme's name only when set. Meridian's is "Mainly for Meridian School students." St Andrew's has none until Bex gives one.

**Times:** a programme with no end time was read as "9:00–9:00 AM" (seen in #345's TEST screenshots; live Lil Kickers and Kickers have end times). `timeRange` now says the start once.

**Photo strip:** moved out of this PR to #349 (12 Dec, HQ: the strip broke live with Bex's new portrait photos, so the fix ships on its own off main). This PR leaves the strip as it is on main.

**Coaches section:** one line under "Meet the Futprep coaches": "Coach Alexander Thompson, Head Coach of the Bahamas U14 Boys National Team." The words are Bex's. Alex's coach profile (`position_title` "Founder & CEO · Coach") is unchanged.

## Data step for HQ (sent, not run)

Run only after 0026 is applied AND this PR is deployed (main's code shows a waitlist card's ages as numbers, so the placeholders would show), on Bex's OK:

```sql
insert into public.programs (organization_id, slug, name, program_type, audience, age_min, age_max, coed, location, day_of_week, start_time, end_time, capacity, active, is_public, coming_soon, waitlist_show_ages, waitlist_show_schedule, waitlist_note)
values
 (1, 'futprep-meridian-futsal', 'Meridian Futsal', 'term', 'children', 0, 18, true, 'Meridian School', 'Tuesdays and Thursdays', '3:45 PM', '4:30 PM', 1, true, false, true, false, true, 'Mainly for Meridian School students.'),
 (1, 'futprep-st-andrews', 'Futprep St Andrew''s', 'term', 'children', 0, 18, true, 'St Andrew''s', 'Tuesdays and Thursdays', '3:30 PM', '4:45 PM', 1, true, false, true, false, true, null)
returning id, slug;
```

* The ages 0–18 and capacity 1 are placeholders the table requires. They're never shown.
* No term row is made, so nobody can register for it.

## Order

1. #345 merges with 0025 applied.
2. 0026 is applied.
3. This PR merges.
4. HQ inserts Meridian and St Andrew's.

Until 0026 is applied, this code can't read the coming programmes. The page then drops its waitlist cards rather than failing, and the waitlist form refuses.

## Tests

* `lib/futprepMatchday.test.ts`:
  * the default card has no When or Where;
  * a switched-on card shows the days, time and place, and hides the ages;
  * an empty time or place is left out.
* `db/programmeInterest.integration.test.ts` checks 0026's defaults on a coming programme (CI, local stack).
* `npx tsc --noEmit` is clean. The four page and waitlist test files pass (12 tests).
* Screenshots (Staff screenshots, TEST data, with the TEST "TEST Futsal" programme switched on):
  * `futprep-matchday-schedule-375`;
  * `futprep-matchday-coaches-375` and `futprep-matchday-coaches-1440`.

## Env vars

None.
