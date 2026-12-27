# Futprep demo click-through: report

Asked by HQ for Bex, 16 Dec 2026: a presentable click-through of booking, My times, the desk and Owners, on invented data, for the call.

## What changed

- `scripts/screenshots/seed-demo-clickthrough.ts`: seeds the local stack only (it stops unless the URL is local). It switches off the TEST fixture's Futprep programmes and places, then adds invented ones: Harbour Field and Eastside Park, Coach Jordan T., three programmes with a live Term 2, 18 children (first name plus initial), parents at `@example.com` with phones 242-555-0120 to 0137, payments, open times and three private requests. The logins use the screenshot PIN from the workflow's secret; none is printed.
- `scripts/screenshots/demo-clickthrough.mjs`: four steps at 375 and 1440: the parent books, the coach's My times, the desk sees the request, Owners.
- `.github/workflows/demo-clickthrough.yml`: runs the above on a throwaway Supabase stack in CI and uploads the shots as an artifact. Started by hand or by a push to this branch.
- Owners (`app/futprep/staff/owners/page.tsx`, `lib/futprepOwners.ts`): a programme shows "4 owe · $1,200" in place of a bare count, and with no live term nothing is counted (Security's nit on #368, with a test).
- Desk (`PrivateSessionManager.tsx`): an accepted card's Accept button reads "Change coach", and its message says "Coach updated. The parent was not emailed again." (the server emails only on the first accept). The Where hint reads "Field or park name" in place of a real field.

## Migrations, env vars

None. Server code is unchanged.

## Tests

Type-check clean; `app/futprep/staff` tests and `lib/futprepOwners.test.ts` pass. The demo workflow ran green (run 49901522172) and its shots are in the Tandem evidence folder.
