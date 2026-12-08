# Adon's fixes: Events & weddings opens /weddings, and the "N open" count stays on one line (follow-up to #336 and #339)

8 Dec 2026. Asked by HQ after #339 merged (Bex's policy: every business has its own PortPass page; its own website is separate). No migration, no env vars.

## What changed

* `lib/navSections.ts`: `OFF_SITE_SECTIONS` no longer lists `weddings`. Bahamas Weddings By The Sea's page is on portpassbahamas.com again (#339), so Events & weddings in the Browse menu, home, footer and search opens /weddings (its live count shows as "1 open") instead of /industries/events-weddings. /industries/events-weddings now sends you to /weddings, as other live industries do. The Shop stays off-site while it is switched off.
* `app/globals.css`: in the laptop Browse dropdown, the "N open" count no longer wraps (`white-space: nowrap; flex-shrink: 0`); a long name such as "Arts, culture & entertainment" wraps instead (HQ's look check of #336).
* `lib/navSections.industries.test.ts`: a test that weddings is not off-site and that Events & weddings opens /weddings with its live count.
* `docs/ops/STATE.md`: #336 (migration `202610280021_interest_industries` live, applied by HQ before the merge), #339 and #338 moved to "Live on production"; this PR added to "In flight".

## Tests

* `npx vitest run lib/navSections lib/industries`, and the full unit suite.
* `npx tsc --noEmit`.

## Screenshots

The Staff screenshots workflow runs on this PR (its paths include `lib/navSections.ts`): see `fixes2-browse-menu-1440` and `fixes2-home-industries-*` in the artifact for the Events & weddings card and the dropdown count.
