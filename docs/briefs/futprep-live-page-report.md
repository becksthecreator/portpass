# Futprep's PortPass page matches its registration form

10 Dec 2026. Bex, via HQ: "fix live page first". No migration, no env vars, no live database change.

## Where each value came from (production, read-only)

| What | Page (/sports-fitness/futprep-athletics) | Form (/futprep/register) |
| --- | --- | --- |
| Lil Kickers price | `offerings` row `lil-kickers`: 3500, `per_session` ("$35 per session") | `program_terms`, Lil Kickers Term 2: 3400 a session, 34000 a term |
| Kickers price | `offerings` row `kickers`: 4500, `per_session` ("$45 per session") | `program_terms`, Kickers Term 2: 4200 a session, 42000 a term |
| Term dates | `offerings.term_start` / `term_end`: 5 Sep – 5 Dec 2026 (Term 1) | `program_terms` Term 2: 9 Jan – 13 Mar 2027 |
| "Open now" | Code: every business page's badge (`OrganizationTemplate` passes `isOpen`) | n/a |
| Lil Kickers time | `offerings.schedule_text` "Saturdays, 9:00-9:35 AM" and the inclusion "35-minute Saturday session, 9:00" | `programs.start_time` / `end_time`: 9:00 AM – 9:30 AM (and `app/futprep/config.ts`, the empty-database seed: 9:30) |

## What changed

* `lib/futprepTermPrices.ts` (new): a Futprep class (an offering of type `program`) takes its price and term dates from its first open public term, the same rows the form charges from (`db/futprepTermPrices.ts` reads them through `listFutprepOffers`). The price reads "$340 a term or $34 a session". The badge reads "Term 2 · registration open · starts Sat 9 Jan" (the card's chip: "Term 2 · registration open"). With no open term, the class keeps its offering's own price and the badge is not shown.
* The business page, its class pages (`/sports-fitness/futprep-athletics/lil-kickers`, `/kickers`) and the Sports & Fitness card use it, and so do the page's search description and structured data. The card's "From" price is now $34 per session.
* `IdentityBlock`, `OrganizationTemplate`, `OfferingTemplate`: an optional `badge` in place of "Open now". `OfferingsBlock`: an optional `priceLabel` on an offering. Every other business is unchanged.
* Screenshots: `futprep-live-page-375`, `-1440`, `futprep-live-class-375`, `futprep-live-card-375` and `futprep-live-register-375` in the Staff screenshots artifact (CI's throwaway database, TEST data). On that database Futprep (organisation 1) is made by the seed after the migrations that give it its listing, so `scripts/screenshots/seed-staff-fixture.ts` now gives it a TEST listing (two class cards with the old per-session prices, a TEST phone number) and publishes it; the term prices it shows come from the seed's open Term 2 (Security & QA, M1).

## Changing the prices (Alex's OK, perhaps $320 / $400)

One place: the Term 2 rows in `program_terms` (`weekly_fee_cents`, `term_fee_cents`), from the staff screens or one SQL update sent to HQ first. The form, the page, the class pages and the card all follow.

## Not changed, for Bex

* Lil Kickers' time. The database holds both: the class offering says 9:00-9:35 ("35-minute"), the programme (and so the form) says 9:00–9:30. The page keeps showing 9:00-9:35 until Bex confirms; then one SQL update to whichever row is wrong, sent to HQ first.
* The private sessions on the page and on /futprep/coaches ($35 for 30 minutes, $70 for 60) are their own prices, not class prices, and stay.
* /futprep/trial and the homepage's Futprep card already read the open terms, as the form does.
* Search lists no prices.

## Tests

* `lib/futprepTermPrices.test.ts` (new): the price label, a class taking its term's price and dates (time untouched), a private session and a closed class left alone, the first open term winning, and the badge.
* `npx tsc --noEmit`; full unit suite: 1,302 passed, with the two known timeouts (`lib/repoFiles.static.test.ts`, `app/api/applications/[id]/route.test.ts`) passing when run alone.
