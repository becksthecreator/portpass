# Sections for every kind of business: report

Branch `feat/sections-every-business`. Bex's go, 29 Nov 2026.

## What it is for

Three new businesses need a home: a tutor, Pro Green & Clean (pressure washing and exterior cleaning) and Emanji School of Performing Arts (classes for under-18s). Today only Sports & Fitness shows on the site; the other sections were hidden on 19 Oct (#241).

## How sections work (found first)

* Sections and subsections are rows in `public.categories`. `is_visible` is toggled in **Admin → Sections** (`/admin/sections`, Show / Hide), with no deploy. #241 changed no migration: the hiding was done in that screen, in the live database.
* Everything public reads the table through `listSections()` (visible rows only): the section page (`app/[category]`), subsection pages (`app/[category]/[slug]`), the header and Browse sheet (`lib/navSections.ts`), search (hides businesses whose section is hidden) and the sitemap (a section or subsection is listed only once it has a live business).
* The demo business can never be published, listed, approved or given a domain (database check from `202610150001_demo_business.sql`), and section pages list only approved, live or published rows, so it stays off every section, whatever is shown.
* "No price, no publish" is checked per business at publish time, not per section, so it holds in every section.
* `lib/sections.ts` is the compiled mirror for when there is no database; `db/categories.integration.test.ts` fails CI if it drifts from the migrations.

## What changed

* Migration `supabase/migrations/202610280017_services_entertainment_subsections.sql` (rows only, safe to re-run): Services → Tutoring (`tutoring`), Cleaning & Pressure Washing (`cleaning-pressure-washing`); Entertainment → Performing Arts (`performing-arts`, template `program`, so its offerings are classes by the term). It does not change any section's visibility.
* `lib/sections.ts`: the three subsections, and plain section lines ("Tutors, cleaners, photographers and repairs you can book."; "Performing arts classes, events, DJs and party rentals.").
* `app/_components/blocks/categoryLabel.ts`: Services had no label (a card would have shown "services"); now "Services".
* `app/_components/CategoryPage.tsx`: "Run a tutoring business?", "Run a cleaning or pressure-washing business?", "Run a performing arts school?" on the coming-soon pages.
* `lib/seo/jsonLd.ts`: schema.org kinds for the three (EducationalOrganization, HomeAndConstructionBusiness).
* Tests: `lib/sections.test.ts` (new), `lib/seo/seo.test.ts`, `db/accounts.integration.test.ts` (Entertainment's list).
* Not touched: booking request code, Futprep, `lib/businessKinds.ts` (the /apply "School, tutoring or a camp" kind still has no section; mapping it is a follow-up).

## To switch the sections on (a founder, after 0017 is applied and this merges)

1. Admin → Sections (`/admin/sections`).
2. Press **Show** on Services, then on Entertainment. Each new subsection is already shown inside its section.
3. Hide any subsection that should not show yet (e.g. Photo Booths) with its own **Hide**.
4. Put each business in its section and subsection (Admin → Businesses). A section page is noindex and out of the sitemap until its first business is live; a business still needs a real price to publish.

Note: Emanji's students are children, so its registration details follow rule 3 like Futprep's. Home page copy still says sports, clubs and gyms in places; that is a copy decision for when the sections go on.

## Tests run

* `npm test`: 1216 tests passed; one file (`lib/imageProcess.test.ts`) could not load on this machine because Windows Application Control blocks the `sharp` module. Unrelated; CI runs it.
* `npx tsc --noEmit`: clean.
* `npx next build --webpack` could not run here (the worktree's node_modules is a link, which breaks one relative font path); CI runs the build and the integration tests (including the mirror check and Futprep's).
* Screenshots: no screen changed layout. 375px screenshots of the Services and Entertainment pages come from the CI screenshot workflows once the sections are shown.

## Env vars

None.
