# Adon's fixes, PR 1: industries and plain words (8 Dec 2026)

Adon reviewed the site and the app; Bex approved his ten fixes, and HQ asked for them as small PRs. This is PR 1 of 8: fixes 4 and 7, and the broken sentence on the search page.

## What changed

- **The 16 industries, in one place.** `lib/industries.ts`: Tourism & hospitality, Financial services, Real estate & construction, Food & drink, Retail & Bahamian brands, Health & medical, Beauty & wellness, Sports & fitness, Education & tutoring, Events & weddings, Tours, boats & water sports, Marine, fishing & agriculture, Transport & logistics, Legal & professional, Arts & entertainment, Home & trade services. Each maps to a site section where one fits (Sports & fitness, Events & weddings, Tours, Arts & entertainment, Retail, Home & trade services, and Tourism & hospitality to Venues), so a lead still lands in the right place. PR 2 uses the same list for "Browse by industry".
- **Fix 4, /apply.** "Kind of business" is now "Industry", with the 16, then "My industry isn't listed" and a text box. An old page's answers ("salon-beauty", "venue" and so on) still work, mapped to their industry. The admin email and the lead's note say "Industry".
- **Fix 7, business setup.** "Offering" is gone from what owners read: the step is "What you sell", the form is "Add a service or class", the dashboard heading is "What you sell", and the page checklist counts "services and classes". The database is unchanged (`offerings`).
- **Search, nothing found.** The line read "…every week. Browse the sections, or tell us…", and Adon saw it as "…every week. , or tell us…" (the link text didn't show for him). It is now one sentence that reads whole either way: "PortPass adds businesses every week. Tell us what you're looking for and we'll let you know when it's here.", with the middle part linking to /tell-us.

## Files

New: `lib/industries.ts`, `lib/industries.test.ts`, this report. Changed: `lib/businessKinds.ts` and its test, `app/apply/ApplicationForm.tsx`, `app/api/applications/route.ts` and its integration test, `lib/email.ts` (one label), `app/business/setup/SetupWizard.tsx`, `app/business/[slug]/page.tsx`, `lib/pageChecklist.ts` and its test, `app/search/page.tsx`, `scripts/screenshots/capture.mjs`, `.github/workflows/staff-screenshots.yml` (runs for these files), `docs/ops/STATE.md`.

## Migrations and env vars

None.

## Tests

- `npx tsc --noEmit` clean; `npm test` passes.
- `lib/industries.test.ts`: the 16 names in order, unique slugs. `lib/businessKinds.test.ts`: the 16 then "My industry isn't listed", old kinds and old section links still work, anything else refused. The applications integration test (CI) checks the stored industry and the old-page path.
- Screenshots at 375px in the staff screenshots artifact: `fixes1-apply-industry-375`, `fixes1-search-none-375`, `fixes1-setup-what-you-sell-375`, `fixes1-dashboard-what-you-sell-375`.

## Not in this PR

Fixes 1, 2, 3, 5, 6, 8, 9 and 10 follow in their own PRs (plan sent to HQ, 8 Dec).
