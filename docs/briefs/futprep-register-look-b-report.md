# Futprep's own pages in look B "Matchday"

12 Dec 2026. Bex, via HQ: "i still dont like what happens when we press registers that page color does not match what we have now ... we need it to have the same style as option b".

## What changed

These pages now use look B, as on Futprep's PortPass page: black, pink and bone, with headings in the site's Archivo at 62% width, heavy and upper case.
* the register form and its steps (three-tap and classic), and the confirmation;
* the return-link page;
* the registration status pages (`/futprep/my`, `/futprep/my/<code>`, `/futprep/my/<code>/complete`);
* private-session booking (`/futprep/book`, and the booking on the coaches page);
* the coaches page;
* the camps page.

This is a look-only change: every field, word, step and stored value is the same. Futprep only. The waitlist form already sits on the look B page, so it needed nothing.

* **Colours:** `MATCHDAY` in `lib/futprepTheme.ts` maps black, pink and bone onto the eight Futprep tokens. The older Futprep rules read those tokens, so they turn black, pink and bone without being rewritten. Each page's `<main>` takes them inline (`app/futprep/matchdayLook.ts`). These pages no longer read the Flamingo Night tokens from Futprep's row.
* **Shapes and type:** `app/futprep/matchday-look.css` is scoped to the page root's id (`#fm-look`), so it wins over the older rules without `!important`.
  * Pink buttons with white words and 6px corners; secondary buttons outlined.
  * Black step marks; bone panels.
  * A chosen card gets a black hairline on bone.
  * Black initials for coaches without a photo.
* **Camps:** the page set its headings in the business serif (Fraunces). It now uses Archivo, as the other pages do.
* **"Holiday camps" link:** shown on the register page and the coaches page only while a camp is open. Bex said there's no Christmas camp this year. The link wasn't broken: `/futprep/camps` says "No camps open right now".

* **Footer (HQ, from Adon's page notes):** every Futprep page now reads "Futprep Athletics · Bookings by PortPass" in place of "Booking and payments powered by PortPass", so nothing implies card payments work. This covers the PortPass page, its class pages, coaches, booking and camps. Other businesses' pages still carry the old line; that's a separate change.

## Contrast

`lib/futprepTheme.test.ts` checks every pair these pages put text on to WCAG AA:
* white on the pink (6.1:1) and on black;
* black on white and on bone;
* the darker pink as text on white and on bone;
* the light pink on black.

## Screenshots

* **Before (live, 12 Dec):** register (pick, and "Who's playing" for Lil Kickers), coaches, camps, status lookup and booking, each at 375 and 1440. In the shared notes folder, `register-look-b/before-live/`.
* **After (TEST data):** the Staff screenshots run on this PR, as `look-b-*-375` and `look-b-*-1440`:
  * register pick, who, done and the classic form;
  * book, coaches, camps and status.
  * The return-link page needs a live link, so it isn't shot; it is the same form as the classic one.
* **Preview while building:** the new CSS and tokens injected into the live pages in a browser (read-only, nothing submitted), in `register-look-b/preview-injected/`. There's no sideways scroll at 375 or 1440. That preview still shows the "Holiday camps" link, because it is live code.

## Tests

* `npx tsc --noEmit` is clean.
* The full unit suite passes: 156 files, 1322 tests.
* New: the Matchday contrast test.

## Not changed

* Fields, words, validation, storage and emails.
* The staff pages.
* PortPass's other businesses.
* The Flamingo Night tokens on Futprep's row, which the emails still use.

Migrations: none. Env vars: none.
