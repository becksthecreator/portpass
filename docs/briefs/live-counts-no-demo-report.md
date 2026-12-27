# The "N open" counts never count the demo business

8 Dec 2026. Security's note on #340, opened on HQ's word. No migration, no env vars.

## What changed

* `db/organizations.ts`: `liveCountsByCategory`, which gives the "N open" counts in the Browse menu, home and section pages, now filters `organizations.is_demo = false` as well as `is_published = true`. The database already keeps the demo unpublished (`202610150001_demo_business.sql`, a check constraint), so nothing changes on the live site today; the counts just no longer rely on that alone (CLAUDE.md rule 10).
* `db/liveCounts.test.ts` (new, no database): a fake client applies each filter the way PostgREST would. With a published business, a published demo and an unpublished business, the count is 1. Without the new filter it is 2, and the test fails (checked).
* `docs/ops/STATE.md`: #340 moved to "Live on production"; this PR added.

## Tests

* `npx vitest run db/liveCounts.test.ts`, then the full unit suite.
* `npx tsc --noEmit`.

No screens change, so there are no screenshots.
