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

## Second commit: the CEO overview menu at 1440px (asked by HQ, 29 Nov)
- **The problem:** the CEO's menu has 14 links. On a laptop it squeezed into three ragged lines beside the brand.
- **The fix:** the menu now takes the room it needs beside the brand (at least 720px), and its links never break in the middle.
- **Checked** with the same markup at 1440px:
  - the CEO menu is 2 even rows, in an 83px header;
  - the coach menu stays 1 row, in a 68px header.
- **Checked** at 375px:
  - the CEO menu is 5 compact rows, in a 296px header that isn't sticky;
  - the coach menu is 2 rows;
  - the page stays 375px wide.
