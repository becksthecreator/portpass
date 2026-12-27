# Business pages: the one-liner, an About section, no "Open now" — report

Bex asked via HQ on 11 Dec 2026, after looking at Tyra's draft page (org 13). This fixes two bugs in the shared business-page template, so the fix applies to every business that uses it, not only Tyra's. Nothing is new beyond those two fixes: the colours, the registration-opens date and the price wording wait for Bex.

## The bugs

1. **The one-liner and the description never showed.** `OrganizationTemplate` didn't render `organizations.one_liner` or `description`. They were only used in search results, cards and link previews.
   - Now the one-liner sits under the business's name in the hero, in all three hero layouts: photo, split, and the business-colour header.
   - The description is a new "About <business>" section after the proof row. It's plain text, one paragraph per blank line.
   - Each shows nothing while it's empty.
2. **"OPEN NOW" with no hours.** The template always passed `isOpen`, so every page said "Open now", even though PortPass keeps no opening hours anywhere.
   - `isOpen` and the "Open now" / "Currently closed" badge are gone.
   - A page can still pass its own badge line, such as Futprep's "Term 2 · registration open". The same fix applies to class pages (`OfferingTemplate`).

Futprep and BWS have their own pages, so neither changes.

## Files

- `app/_components/blocks/IdentityBlock.tsx`: the `tagline` prop; `isOpen` removed.
- `app/_components/blocks/AboutBlock.tsx` and `about.ts` (new).
- `app/_components/blocks/about.test.ts` (new).
- `app/_components/blocks/OrganizationTemplate.tsx`, `OfferingTemplate.tsx`.
- `app/globals.css`: `.tpl-identity-tagline` and `.tpl-about`.
- `scripts/screenshots/seed-staff-fixture.ts`: the TEST lime gym gets a TEST description.
- `scripts/screenshots/capture.mjs`: `template-about-hero-375`, `template-about-375`, `template-about-1440`.
- `docs/ops/STATE.md` and this report.

No migration, no env var, no API or data change.

## Tests

- `npx tsc --noEmit` is clean.
- The new tests pass (4), and the full unit suite has 1,356 tests.
  - In one full local run, `lib/repoFiles.static.test.ts` failed once. It passes on its own, so I believe the full run was slow, not broken. CI runs it again.
- Screens: the Staff screenshots run takes the three shots of the TEST lime gym's preview at 375 and 1440 px.
