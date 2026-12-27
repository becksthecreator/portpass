# Futprep Lil Kickers is 9:00–9:30 AM everywhere

10 Dec 2026. Bex confirmed the class times via HQ: Lil Kickers Saturdays 9:00–9:30 AM, Kickers Saturdays 10:00–10:45 AM.

## Where the times live (production, read-only)

| Where | Lil Kickers | Kickers |
| --- | --- | --- |
| `programs` (the class; /futprep/register reads it) | 9:00 AM – 9:30 AM | 10:00 AM – 10:45 AM |
| `program_terms` | no times (daily start and end are empty) | no times |
| `offerings` (the class card on Futprep's PortPass page and class pages) | "Saturdays, 9:00-9:35 AM" and "35-minute Saturday session, 9:00": **wrong** | "10:00-10:45 AM", "45-minute": right |
| `app/futprep/config.ts` (the empty-database seed) | 9:30 AM | 10:45 AM |
| Futprep's FAQs, description, one-liner | no times | no times |

## What changed

* `supabase/migrations/202610280022_futprep_lil_kickers_30_minutes.sql`: the Lil Kickers card reads "Saturdays, 9:00-9:30 AM" and "30-minute Saturday session, 9:00". One row; running it again changes nothing. **Applied live** by HQ on 10 Dec, on Bex's OK in chat: offering 1 now reads "Saturdays, 9:00-9:30 AM · Lyford Cay Lower Campus Soccer Field" and "30-minute Saturday session, 9:00".
* `README.md`, a comment in `lib/futprepTerms.ts`, and the staff Add-programme form's example end time: 9:30 AM.
* The older migrations that first wrote 9:35 (`202609090003`, `202609211002`) stay as they are; this one runs after them.

## Tests

* The full unit suite and `npx tsc --noEmit`. The migration runs on CI's throwaway database in the integration job.

No screens change apart from the Lil Kickers card's time once the migration is applied, so there are no new screenshots; #342's `futprep-live-page-375` and `futprep-live-class-375` show the card.
