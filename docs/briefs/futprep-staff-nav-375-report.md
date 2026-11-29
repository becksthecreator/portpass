# Futprep staff menu at 375px (report)

**Branch:** `fix/futprep-staff-nav-375`
**Date:** 29 Nov 2026
**Context:** this is fix F5 from the Futprep shareholder readiness check.

## What it does
- **The bug:** the shareholder pack run (#309) showed the staff pages' top menu running off the right edge of a 375px phone. The links are Class updates, Private sessions, My days, Programs, Coach pay, Contracts, Parent view, Futprep home, Change PIN and Sign out. It broke the "no sideways scroll" rule.
- **The fix:** on a phone the menu now wraps onto as many lines as it needs, inside its own bar:
  - each link stays whole and is at least 40px tall;
  - the bar stops being sticky on a phone, so the taller menu doesn't cover a third of the screen while a coach scrolls the roster.
- On wider screens the menu can wrap too, and keeps its place on the right.

## Changed files
- `app/staff.css` (CSS only).
- `docs/ops/STATE.md`.

## Migrations, env vars
None.

## Tests
- Checked at 375px with the same markup and `app/staff.css`: page width 375, the furthest link ends at 360, four rows, no link text broken across lines.
- No code changed, so there are no unit tests to add.
- CI's build and screenshot jobs run on the PR.

## Screenshots
- To see it on the real pages, run "Futprep shareholder pack (TEST data)" once #309 is on `main`. The coach roster and CEO shots show the menu.
