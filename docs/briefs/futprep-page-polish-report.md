# Futprep page polish (look B "Matchday"): report

Asked by HQ for Bex, 12 Dec 2026, after #346. Futprep's PortPass page only (`/sports-fitness/futprep-athletics`). No data, route, migration or env var changes.

## What changed

1. **Cards by age.** Class cards are listed youngest first (Lil Kickers, then Kickers), whatever order the rows come in. Private sessions stay last.
2. **One "Coming in Term 2" block.** The six coming programmes used to have a full card each, with an empty photo panel and their own waitlist button. They are now one compact block under the classes:
   - each programme as a small bone tile with its title, its age tag (unless switched off), the note and the days and place (only when switched on);
   - one line: "Prices and any details not shown here are not confirmed yet.";
   - one "Join the waitlist" form with a programme choice (same API, same fields, nothing about the child).

   The heading reads "Coming in {term}" from the open term ("Term 2"), or "Coming soon" when no term is open.
3. **Phone text sizes (760px and under).**
   - Buttons and body text: 16px.
   - Age tags: 14px bold.
   - When/Where labels and values: 16px.
   - "or $34 a session": 14px.
   - The Term 2 pill: 14px.
   - Waitlist labels: 14px; waitlist inputs: 16px.
4. **Coaches as stored.** The coaches section shows the first coach in the stored order (Coach Alexander Thompson, sort order 10) with his stored title and his **whole stored bio** (Bex: "keep the full bio"). The other coaches follow as name plus stored title. No initials, no empty photo boxes.
   - This replaces the one hand-written line about Alex from #346. Bex's "keep the full bio" covers it: the bio is his own stored text.
5. **Fundamentals.** A card's title drops an "(ages 3-5)" its row name carries ("Fundamentals"); the age tag says "Ages 3–5" with an en dash. This is display only: no row is renamed.
6. **"Book a session".** Checked: the private sessions card still links to `/futprep/coaches`. It stays visible (Bex, 10 Dec).
7. **Footer.** Not touched here: #350 changes it to "Futprep Athletics · Bookings by PortPass" on every Futprep page, this one included.
8. **Photo strip with two photos** (HQ, live at 1440). At desk width the two wide tiles crop lower (`object-position: center 70%`), so the Kickers photo shows the players, not the sky. Phone is unchanged.

Unused CSS for the old waitlist cards is removed.

## Files

- `app/sports-fitness/futprep-athletics/FutprepMatchday.tsx`
- `app/sports-fitness/futprep-athletics/WaitlistButton.tsx` (one form with a programme choice)
- `app/sports-fitness/futprep-athletics/futprep-matchday.css`
- `lib/futprepMatchday.ts`: `classCards` and `waitlistCards` sort by age; new `cardTitle` and `coachLineup`
- `lib/futprepMatchday.test.ts`
- `scripts/screenshots/capture.mjs`: the old waitlist-card shots now point at the new block, plus `futprep-polish-{programmes,coming,coaches}-{375,1440}`
- `scripts/screenshots/seed-staff-fixture.ts`: one more TEST coming programme, "FutPrep TEST Fundamentals (ages 3-5)", on the throwaway database only
- `docs/ops/STATE.md` and this report

## Tests

- `npx tsc --noEmit`: clean.
- `lib/futprepMatchday.test.ts`: 13 tests pass. New tests cover:
  - classes youngest first;
  - coming programmes youngest first, with hidden ages last;
  - card titles without "(ages …)";
  - the coach lineup, which keeps the stored order and titles and only the first coach's whole bio.
- Full unit suite: 1328 of 1330 pass. The two that failed (`lib/repoFiles.static.test.ts` and `app/api/applications/[id]/route.test.ts`) pass when run alone; they time out under the full parallel run on this machine and touch nothing here.

## Screenshots

- **Before (live, production, read only):** the shared notes folder, `futprep-polish/before-live/` (page, programmes, coaches and strip at 375 and 1440). There is no horizontal scroll at either width.
- **After (TEST data):** the Staff screenshots run on this PR, `futprep-polish-*-375/1440` and the updated `futprep-matchday-*` shots.

## Not in this PR

Filters, the age animation, FAQ and "what happens next" (not in scope until Bex or Alex say). No font change (Bex has the Barlow Condensed comparison).
