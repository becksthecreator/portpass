# A class paid by the month, and every business's class prices from its term

10 Dec 2026. Bex's "Yes, all eight" (via HQ), D2: Tyra's Tutoring's term fee is B$1,600, shown as "$400 a month · 4 months ($1,600)", with no weekly option; Tyra sends a $400 Request payment each month. HQ: "The term-price and per-month PR comes after #342 merges", following Futprep's pattern so the page, the card and the form agree.

## What changed

* Migration `supabase/migrations/202610280029_offerings_price_per_month.sql`: `offerings.price_unit` may be `per_month`. It widens the check only, and every existing value stays valid. **Not applied**: HQ applies it live on Bex's OK, before this merges.
* `lib/futprepTermPrices.ts`: the price a class shows comes from its open term, for any business:
  * a term with a weekly fee: "$340 a term or $34 a session" (Futprep, unchanged);
  * a term with no weekly fee: "$1,600 a term";
  * a term with no weekly fee whose class offering is priced per month, where the months divide the term fee: "$400 a month · 4 months ($1,600)".
* `db/futprepTermPrices.ts` takes a business's id.
* Every business page (`app/[category]/[slug]`) and every section card (`CategoryPage`) use these prices and the term badge ("Term 1 · registration open · starts …"), as Futprep's own page already did. A business with no open term is unchanged ("Open now", its offerings' own prices). A card whose cheapest class is paid by the month shows the whole plan, not "From $400 per month".
* The register form (`/<section>/<slug>/register`): a class with no weekly fee shows its term fee on the class step. For a class paid by the month, the line says "$400 a month · 4 months ($1,600)", in the same words as the page. The form already hid the weekly choice for such a term.
* `lib/futprepTerms.ts` `paymentPlanFor`, used by both registration paths in `db/registrations.ts`: a term with no weekly fee is charged for the term whatever the form sent. Before this, a hand-made request asking for "weekly" on such a term would have owed $0.
* "Per month" as a price unit: `app/_components/blocks/format.ts` ("$400 per month"), the offerings API and the setup wizard's list.

## Setting up Tyra's class (no code)

1. My business → Registrations: add the class (a class, weekly for a term), with **Weekly fee blank** and **Term fee 1600**.
2. Her class offering (What you sell): **price 400, Per month**. The class and the offering must share a slug: that is how the page matches a class card to its term (Futprep's are `lil-kickers` and `kickers` on both). A class takes its slug from its name when it is made. Tyra's offering is *named* "…Program 2027" but its slug is `bgcse-biology-mastery-programme-2027`, so the class must be named **BGCSE Biology Mastery Programme 2027** (with "Programme"). The offering also needs its link set to `/education/tyras-tutoring/register?program=bgcse-biology-mastery-programme-2027`, or its card says "Request to book" beside the Register button.
3. HQ runs the `registration_opens_at` SQL (14 Dec). Until the term opens, the page shows the offering's own "$400 per month" and "Open now"; it is not published before then anyway.

Location stays "Location to be confirmed". No phone, WhatsApp or success rate is shown or made up.

## Not changed

* Futprep: same prices and badge as #342; its card's "From $34 per session" is unchanged.
* There is no class page for a business other than Futprep. The class card is on the business page.
* Card payments: none. Tyra is paid directly, by the month, by Request payment.

## Screenshots

`tutor-month-page-375`, `-1440`, `tutor-month-register-375`, `-1440`: a TEST tutor (`test-delete-tutoring`) under Education & Tutoring, with one TEST class. The term is $1,600 with no weekly fee and the card is $400 per month. They come from `scripts/screenshots/seed-staff-fixture.ts`, on the screenshot workflow's throwaway database. They need migration 0023 (#306) on `main`.

## Tests

* `lib/futprepTermPrices.test.ts`: the monthly label and price, the term-only label, a monthly price that doesn't divide the term fee, and a term with a weekly fee keeping both prices.
* `lib/futprepTerms.test.ts`: `paymentPlanFor`.
* `npx tsc --noEmit` clean.

## Brought up to date, 27 Dec 2026

* Merged `main` (as of #369). The page keeps #306's hidden-section lookup, so a business under a section that isn't shown yet still opens.
* The migration was 0024. It is now `202610280029`, after the highest number on `main`. Still **not applied**.
* The class must be public with its term open before the page shows the monthly plan, so set up steps 1 to 3 above before Tyra's page goes live.

* **Bug found and fixed**: the monthly plan only showed for an offering of type "program", but the Tutoring subsection saves every offering as "service", so Tyra's page and card would never have shown it. The class is now matched by its slug, whichever of the two types it has, and is shown as a class. The TEST tutor in the screenshots now has the subsection and type a real tutor gets.

## Env vars

None.
