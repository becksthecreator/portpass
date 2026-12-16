# Futprep private-session prices: $40 for 30 minutes, $80 for 60 (16 Dec 2026)

Bex confirmed the figures himself, through HQ: private sessions are $80 for 60 minutes and $40 for 30 minutes, for all coaches. They were $35 and $70.

## Where the price lives

- One price for all of Futprep, not per coach and not in code. It is in two live `offerings` rows of type "service":
  - id 13 `private-1on1`: $35, with the bullets "30 minutes · 1 child · $35 a session".
  - id 37 `private-60`: $70, with the bullets "60 minutes · 1 child · $70 a session".
- Every page a parent sees reads those rows: the coaches page card, /futprep/book, the offering pages and the business card. In code, $35/$70 appears only in comments.
- The business offerings editor can change the price but not the bullets, so a hand edit would leave "$35 a session" showing. That is why this is a migration.

## What changed

- `supabase/migrations/202610280028_futprep_private_session_prices.sql`: one `update` of `offerings`. It sets `price_cents` 3500→4000 and 7000→8000 and the matching bullet, plus `updated_at`. Nothing else is touched.
- **Guarded on the current values.** A row changes only if it is still Futprep's (`organizations.slug = 'futprep'`), still that slug, still $35 or $70, and still carries exactly the old bullets. If anyone has changed a row since, it is left alone and the update is a no-op. A local stack has no such rows (its Futprep organisation is made after the migrations), so it is a no-op there too.
- **Dry run (read-only, 16 Dec):** the guard was run as a `select` against the live database. It matches exactly ids 13 and 37 with the expected old and new values. Nothing was written.
- `lib/futprepPrivatePricesMigration.test.ts` checks the migration is one update of `offerings` and nothing else. It sets only the price, the bullets and `updated_at`, names only the two slugs with the right old and new values, and carries every guard.

## Not applied

This PR does not apply the migration. Applying it to the shared database and merging both need Bex's own yes, which HQ is asking for. Apply it before or with the merge. Pages read the rows directly, so the new prices show as soon as it is applied, with or without this PR's code.

## Effects

- Requests already sent keep the price they were made at (`private_session_requests.price_cents`). New requests use $40/$80.
- Coach pay (what Futprep pays a coach per 30/60) is separate, per coach, on /futprep/staff/ops, and does not change.
- The unpublished tiers (pair, trio, group, pack, party) and Lil Kickers/Kickers are not touched.

## Migrations, env vars

- Migration `202610280028`, the next number after main's highest (`202610280027`). The paused client-progress-link worktree also has a local `202610280028`. It was never pushed or applied, and it will be renumbered if that work resumes.
- No env var.

## Tests

- `npx vitest run lib/futprepPrivatePricesMigration.test.ts`: 4 passed.
- CI's integration job applies every migration to a fresh local stack, which checks that the SQL runs.
