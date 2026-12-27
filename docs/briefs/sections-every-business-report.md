# Sections for every kind of business: report

Branch `feat/sections-every-business`. Bex's go, 29 Nov 2026; updated 30 Nov 2026 on Bex's OK for an "Education & Tutoring" section.

## What it is for

Three new businesses need a home: a tutor (Tyra's Tutoring, a BGCSE class from January), Pro Green & Clean (pressure washing and exterior cleaning) and Emanji School of Performing Arts (classes for under-18s). Today only Sports & Fitness shows on the site; the other sections were hidden on 19 Oct (#241).

## How sections work (found first)

* Sections and subsections are rows in `public.categories`. `is_visible` is toggled in **Admin → Sections** (`/admin/sections`, Show / Hide), with no deploy. #241 changed no migration: the hiding was done in that screen, in the live database.
* Everything public reads the table through `listSections()` (visible rows only): the section page (`app/[category]`), subsection pages (`app/[category]/[slug]`), the header and Browse sheet (`lib/navSections.ts`), search (hides businesses whose section is hidden) and the sitemap (a section or subsection is listed only once it has a live business).
* A business filed under a hidden section keeps its register page (`/<section>/<slug>/register`). Its own page did **not**: `app/[category]/[slug]` looked the section up among visible rows only, so the page was a 404. Fixed in the 10 Dec update below.
* The demo business can never be published, listed, approved or given a domain (database check from `202610150001_demo_business.sql`), and section pages list only approved, live or published rows, so it stays off every section, whatever is shown.
* "No price, no publish" is checked per business at publish time, not per section, so it holds in every section.
* `lib/sections.ts` is the compiled mirror of the **visible** rows for when there is no database; `db/categories.integration.test.ts` fails CI if it drifts from the migrations.

## What changed

* Migration `supabase/migrations/202610280023_education_section_and_subsections.sql` (rows only, safe to re-run):
  * a new section **Education & Tutoring** (`education`, template `program`), added **hidden**, last in the order;
  * under it, Tutoring (`tutoring`, template `service`: one-to-one sessions; a tutor's class with places and a term is made in My business → Registrations whatever the template) and Performing Arts (`performing-arts`, template `program`: classes by the term);
  * Services → Cleaning & Pressure Washing (`cleaning-pressure-washing`).
* Performing Arts sits under Education & Tutoring, not Entertainment: Emanji runs term classes for children, like a school, while Entertainment is events, DJs and party rentals. Moving it later is one row in Admin → Sections.
* `lib/sections.ts`: Services gains Cleaning & Pressure Washing and the line "Cleaners, photographers and repairs you can book." Entertainment is unchanged. Education & Tutoring joins the mirror in the PR that shows it (the mirror holds visible rows only).
* `app/_components/blocks/categoryLabel.ts`: labels for Services (a card would have shown "services") and Education & Tutoring.
* `app/_components/CategoryPage.tsx`: "Run a tutoring business?", "Run a cleaning or pressure-washing business?", "Run a performing arts school?" on the coming-soon pages.
* `lib/seo/jsonLd.ts`: schema.org kinds (EducationalOrganization for Education & Tutoring, Tutoring and Performing Arts; HomeAndConstructionBusiness for cleaning).
* Tests: `lib/sections.test.ts` (new), `lib/seo/seo.test.ts`, `db/accounts.integration.test.ts` (the section list, Education & Tutoring hidden with its two subsections, Services' list).
* Not touched: booking request code, Futprep.

## Update, 10 Dec 2026 (Engineering took it over for HQ: Tyra's Tutoring goes live on 14 Dec with the section hidden)

* Rebased on `main`; the migration renumbered from `202610280017` to `202610280023` (after #343's `0022`). HQ applied it live on 10 Dec on Bex's OK, after Security cleared 7fc9677.
* A live business under a hidden section has its own page: `lib/sectionPath.ts` (new, tested in `lib/sectionPath.test.ts`) keeps a hidden section for the business lookup, but a hidden section, and a hidden subsection, still have no page of their own. The business page's breadcrumb leaves out a hidden section (its link would be a 404).
* `app/sitemap.ts`: a live business under a hidden section is listed; the hidden section and its subsections are not. A business is listed at `directoryHref`'s address, so Bahamas Weddings By The Sea (live, under the hidden Weddings section) is listed once, at `/weddings/bahamas-weddings-by-the-sea`.
* HQ's check before merging: with its hidden section now found, `/weddings/bahamas-weddings` would have opened a generic copy of Bahamas Weddings By The Sea's page. `ownPageElsewhere` (`app/_components/blocks/directoryHref.ts`, tested) makes the generic page of a business with its own page a permanent redirect to that page: `/weddings/bahamas-weddings` → `/weddings/bahamas-weddings-by-the-sea`, and the same for `/sports-fitness/futprep` → `/sports-fitness/futprep-athletics` (on `main` it showed a copy). Register pages are separate routes and unchanged.
* `lib/industries.ts`: Education & tutoring maps to `education`. While the section is hidden, the menu's Education & tutoring opens `/industries/education-tutoring`, which lists its live businesses (Tyra's Tutoring) by name and links to their pages. The industry icon is shared (`SectionGrid.tsx`).
* `lib/businessKinds.ts`: /apply still files an applicant under shown sections only, so Education & tutoring applicants keep no section until it is shown.

## To switch the sections on (a founder, after 0023 is applied and this merges)

1. Admin → Sections (`/admin/sections`).
2. Put each business in its section and subsection (Admin → Businesses): Tyra's Tutoring under Education & Tutoring → Tutoring, Emanji under Education & Tutoring → Performing Arts, Pro Green & Clean under Services → Cleaning & Pressure Washing.
3. Press **Show** on a section once its first business is ready (a real price, working contact buttons: rule 7). Hide any subsection that should not show yet (e.g. Photo Booths) with its own **Hide**.
4. A section page is noindex and out of the sitemap until its first business is live.

Note: Emanji's and a school tutor's students are children, so their registration details follow rule 3 like Futprep's. Home page copy still says sports, clubs and gyms in places; that is a copy decision for when the sections go on.

## Tests run

* 10 Dec: `npx tsc --noEmit` clean; full unit suite 1,309 passed (152 files), including `lib/sectionPath.test.ts`, `lib/businessKinds.test.ts` and `lib/industries.test.ts`.
* 29 Nov: `lib/sections.test.ts` and `lib/seo/seo.test.ts`: 24 passed. Earlier run of `npm test`: 1216 passed; `lib/imageProcess.test.ts` cannot load on this machine (Windows Application Control blocks `sharp`); CI runs it.
* `npx tsc --noEmit`: clean.
* CI runs the build and the integration tests (the mirror check, the section list, Futprep's).
* Screenshots: no screen changed layout; no section is shown by this PR.

## Env vars

None.
