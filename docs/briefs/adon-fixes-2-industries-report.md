# Adon's fixes, PR 2: Browse by industry (8 Dec 2026)

Fix 2 from Adon's list, approved by Bex, plus "searching 'wedding' finds nothing". It sits on PR 1 (#334), which adds `lib/industries.ts`.

## What changed

- **All 16 industries, everywhere visitors browse.** The header's Browse menu (desktop panel and phone sheet, now titled "Browse by industry"), the home page, the footer, search and /tell-us list the 16 from `lib/industries.ts`, live or not (HQ's decision). Nothing is shown as live that isn't.
- **Where each one goes.** An industry whose section has a live business opens that section, with its live subsections (today: Sports & fitness). Any other opens `/industries/<slug>`:
  - a live business on its own domain is listed and linked there (Bahamas Weddings By The Sea under Events & weddings, linked to bahamasweddingsbythesea.com, which PortPass serves);
  - otherwise "Be the first [industry] business on PortPass", a link to a free First Look, and a short form (name, email or phone, a note). An empty industry page is not indexed by search engines.
  - Weddings and the switched-off Shop never link to their section pages (both redirect off portpassbahamas.com).
- **"Your industry isn't listed? Tell us".** The last line of the menu, the home list and the footer; the text box is on /industries (`#not-listed`). /tell-us now offers the 16 and "My industry isn't listed".
- **Search.** An "Industries" list finds an industry by name or by the words people type: "wedding" finds Events & weddings, "plumber" Home & trade services. The empty-result sentence is PR 1's.
- The old "Opening next" and "Coming next" lines are gone: the 16 replace them.

## Migration

`supabase/migrations/202610280021_interest_industries.sql` widens `interest_submissions_category_check` with the 16 industry slugs and `industry-not-listed`. Nothing existing changes. **Not applied**: it needs Bex's yes, before this PR merges (until then the new forms would be refused by the database). `lib/interestCategories.ts` mirrors it, and a new test fails if the two lists drift. `/api/interest` now takes a category of up to 40 characters (the longest slug is 26).

## Env vars

None.

## Files

New: `app/industries/page.tsx`, `app/industries/[slug]/page.tsx`, the migration, `lib/interestCategories.test.ts`, `lib/navSections.industries.test.ts`, this report. Changed: `lib/industries.ts` (search words, helpers) and its test, `lib/navSections.ts` (`industryTree`, `getIndustryNav`), `lib/interestCategories.ts`, `app/api/interest/route.ts` (category cap), `app/_components/SiteNav.tsx`, `SiteHeader.tsx`, `SiteFooter.tsx`, `SectionGrid.tsx` (`IndustryGrid`), `app/page.tsx`, `app/search/page.tsx`, `app/tell-us/page.tsx`, `app/globals.css`, `scripts/screenshots/capture.mjs`, `.github/workflows/staff-screenshots.yml`, `docs/ops/STATE.md`.

## Tests

- `npx tsc --noEmit` clean; `npm test` passes (repoFiles.static timed out once in the full run and passes alone, as before).
- `lib/navSections.industries.test.ts`: all 16 in order; a live section opens with only live subsections; an empty industry goes to its own page; weddings and a switched-off Shop never link off-site; an unknown count keeps the section.
- `lib/industries.test.ts`: "wedding", "weddings", "plumber", "food".
- `lib/interestCategories.test.ts`: the list matches the newest migration exactly; every industry is accepted; all fit the API cap.
- Screenshots (staff screenshots artifact): `fixes2-home-industries-375`, `fixes2-browse-sheet-375`, `fixes2-industries-375`, `fixes2-industry-empty-375`, `fixes2-search-wedding-375`, `fixes2-browse-panel-1440`.

## For HQ

- An open PR, `feat/sections-every-business` (migration 0017, an Education section), overlaps with the industries. If it merges, Education & tutoring should map to it in `lib/industries.ts`.
- Fix 3 (home links to the clients' pages) is separate and waits on Bex.

## Adon's spec for fix 2 (relayed by HQ, 8 Dec 2026), second commit

* One list (lib/industries.ts, from #334): two names now word for word with the spec, "Legal & professional services" and "Arts, culture & entertainment" (slugs unchanged), and a short helper line for each industry.
* Home, "Where do you want to go?": all 16 as cards (2 columns on phone, 3 on tablet, 4 on laptop). Live industries first with "Open now"; the rest carry no tag. Line icons for the nine industries with no section, in the style of the Sports & fitness card.
* Browse menu: "N open" only where an industry has businesses (no "Coming soon"); "Book a free First Look →" at the bottom, in red as the one main action; "Tell us" is now a Harbour link.
* Footer: an "Industries" heading with the 16 as links in two columns.
* Search: the heading is "Browse by industry"; the no-results line links "Browse by industry" and "tell us what you're looking for".
* Empty industry page: the /sports-fitness hero, "Be the first … business on PortPass", "Tell us about your business and we'll set up your page.", a form with business name, your name, phone or email, and one line on what you do (button "Tell us"), and "Book a free First Look →". No sample listings.
* The form reuses the interest lead path (`/api/interest` → `interest_submissions`, in Admin with the rest): the business name and the line go in the note, the contact box is filed as email or phone. It sends nothing to anyone. It still needs migration 202610280021 (already in this PR, not applied) for the industry categories. The no-migration alternative is the First Look path (`/api/applications`), which needs a WhatsApp number and no email.
* Screenshots at 390px and 1440px: menu open, home cards, footer, search with results and with none, and an empty industry page (`fixes2-*`, Staff screenshots run).
* Not changed (flagged): "Section" labels in the business setup forms (/business/setup, and the business sign-up in OtpForm, which is #311's area); heading type stays the site's Archivo at its current width.

## HQ's look check of the screenshots (8 Dec 2026), third commit

* The Browse menu (phone sheet and laptop dropdown) lists the 16 in the spec's order. Live-first stays on the home cards only. An industry with businesses shows "N open" and its live subsections (Sports & fitness: Football / Soccer).
* The "1 open" on Arts, culture & entertainment in the CI shot is the throwaway database's TEST photo-booth business; Sports & fitness had none there. On live data the preview shows Sports & fitness "1 open" (Futprep) and no other open industry.
* Industry pages keep PortPass's own colours: they no longer take the category template's teal link colour, so links are Harbour #2463AE (the existing `--harbour` token), with navy, line and muted from the site tokens.
* Screenshots: the Browse dropdown is closed before every 1440px page shot.
