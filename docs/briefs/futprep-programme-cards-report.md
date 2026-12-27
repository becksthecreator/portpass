# Futprep's page: look B "Matchday", class cards from its programmes, and a waitlist

10 Dec 2026. HQ, for Bex: first option B ("the data-driven class cards from programs and program_terms"), then Bex's pick of look B ("Matchday", `page-options/b.html`) with his six decisions. One PR. Bex said HQ may merge it once Security & QA clears it.

## What changed

**The page** (`/sports-fitness/futprep-athletics`, `FutprepMatchday.tsx`, `futprep-matchday.css`):

* Look B in Futprep black (#121212), pink (#D6336C) and bone (#F2EFEA), inside the PortPass header and footer.
* Headings are the site's Archivo at 62% width, weight 900, upper case, scoped to `.fm`. The Fraunces serif is no longer used on this page.
* Small pink text uses a darker pink on light grounds (#B81F55, 5.4:1) and a lighter one on black (#F06A9A, 6.5:1). White on the pink buttons is 4.6:1.
* **Hero:** the term badge, "Football, *properly* taught.", and "Saturday football at Lyford Cay Lower Campus, for ages 1½ and up." (Bex's words; Meridian and St Andrew's are not named). Then "Register for Term 2" and "See programmes".
* **Programmes:** one card per public programme with an open term (`lib/futprepMatchday.ts` `classCards`). Every value comes from the programme's rows, as `/futprep/register` lists them:
  * ages;
  * day and time;
  * place;
  * "$340 a term / or $34 a session", or "$100 for the camp";
  * Register, linked to that programme and term.
* **Waitlist cards:** a programme marked `coming_soon` that is not public gets a waitlist card. It shows only its name and ages, the line "Coming soon. Days, times, place and price are not confirmed yet.", and **Join the waitlist**.
* **Private sessions:** one card listing each published private session's length and price ("30 min · $35", "60 min · $70"), with Book a session (/futprep/coaches).
* **How it works**, the coaches (names from the coach profiles, and a link to /futprep/coaches), and the closing "Save your child's place" block ("Term 2 starts Saturday 9 January"). The mock-up's "national-team coach" line is left out: no source in our data says it. HQ can supply it.
* **Photos:** every slot is optional (hero, class cards, coaches, the strip of four). They show only consent-confirmed photos (the listing's existing rule, `withPhotoConsent`). A slot without one shows a black and pink panel, and the strip is left out entirely.
* The taster and camps cards that used to be on this page are gone. The camp isn't running and the mock-up doesn't have them.

**The waitlist** (migration `202610280025_programme_interest.sql`, **not applied**: HQ applies it before merge):

* `programs.coming_soon` puts a non-public programme on the page as a waitlist card. It never makes a programme registrable; `is_public` stays the only switch.
* `programme_interest` holds the organisation, the programme, a parent's name, and an email or a phone (one is required). No child's details.
  * RLS is on, with a restrictive deny for `anon` and `authenticated`. Only the server writes.
  * Rows are deleted 180 days after they're made, nightly at 08:20 UTC (`purge_expired_programme_interest`, which writes a count to `audit_log`).
* `POST /api/programme-interest`:
  * a fixed field list, checked in `lib/programmeInterest.ts`;
  * a per-IP limit and a hidden field for bots;
  * it saves only for a programme that is still coming soon;
  * nothing is sent to anyone.
* Futprep staff → Programs lists the waitlist (programme, parent, email, phone, date) for the registration desk and the CEO, not coaches.

## Data steps for HQ (sent first, not run)

* Christmas camp (programme 159, term 161; no registrations): HQ deactivated both on 10 Dec, on Bex's instruction, so neither the page nor a direct link offers it. The page shows a camp only while a public camp has an open term, and the old camps card is gone.
* After 0025, on Bex's OK: `coming_soon = true` on Juniors and the three Fundamentals (174–177).
* The place stays as the data has it, "Lyford Cay Lower Campus Soccer Field" (HQ: accurate; no data change).

## Photos: where approved files go

The existing system, no new bucket:

* gallery and strip: `organization_images` rows, files in the public bucket `org-assets` under `org/1/photo/`;
* hero: `organizations.hero_image_url`;
* class cards: `offerings.image_url` (Lil Kickers, Kickers).

Futprep has `photo_consent_required`, so only rows with `consent_confirmed = true` render. `withPhotoConsent` (`db/organizations.ts`) now holds a class card's own photo (`offerings.image_url`) to the same rule. Before, only the hero and the gallery were checked; `lib/photoConsent.test.ts` covers it. On 10 Dec no Futprep registration has a recorded photo-consent answer, so every slot shows the panel until Bex confirms photos. Originals not yet cleared stay out of the repo and out of `org-assets`. The private `hq-transfer` bucket, or off-platform, is the place for them. The registration forms already record `registrations.photo_consent` (yes/no) per child, as a required question.

## Tests

* `lib/futprepMatchday.test.ts`: a class card from its rows with its approved photo; a camp; a term with no weekly fee; waitlist cards with name and ages only, dropped once the programme opens; times, ages, names, private sessions and the closing line.
* `lib/programmeInterest.test.ts`: the waitlist form takes a name and an email or phone and nothing else, and refuses the rest.
* `lib/futprepProgrammeCards.test.ts`: the pricing of the listing (metadata and structured data).
* `db/programmeInterest.integration.test.ts` (CI, local stack):
  * only coming, non-public, active programmes are listed;
  * saving is refused for a public or hidden programme;
  * a browser role can neither read nor write;
  * an email or a phone is required.
* `npx tsc --noEmit` clean. Unit suite: 1,313 tests in 154 files. The one failure was the known timeout in `lib/repoFiles.static.test.ts`, which passes run alone.
* Screenshots (Staff screenshots, TEST data): `futprep-live-page-375`, `futprep-live-page-1440`, `futprep-matchday-waitlist-375` (a waitlist card opened) and `futprep-staff-waitlist-375` (the desk's list).

## Env vars

None.
