# Adon's fixes, fix 3 part 1: Futprep's PortPass page is back on

Bex's policy (8 Dec 2026, via HQ): every business on PortPass has its own PortPass page; its own website, if it has one, is separate. futprep.com becomes Futprep's rebranded site; families sign up and register on PortPass. This reverses the 19 Nov call that sent Futprep's public pages to futprep.com.

## What changed

* `lib/futprepOffSite.ts`: new `FUTPREP_PAGES_ON_PORTPASS = true`, so `FUTPREP_REDIRECTS` is empty and next.config.ts no longer sends /sports-fitness/futprep-athletics, /futprep, /futprep/coaches, the class pages and /futprep/ig to futprep.com. The switch is kept, so the old behaviour is one line away. New `FUTPREP_PORTPASS_PAGE` (/sports-fitness/futprep-athletics) and `FUTPREP_PORTPASS_URL`.
* The directory card (home "Open now", Sports & fitness, search) opens the PortPass page (`directoryHref`).
* On the Futprep pages that stayed on PortPass (registration, taster, camps, booking, the family lookup, class updates, the staff screens), "Futprep home", "Program details", "Back to Futprep" and the staff "Parent view" now open the PortPass page instead of futprep.com. The registration confirmation's WhatsApp share links the PortPass page.
* The two public form APIs, on a host that can't take a request (a preview), now say "Register with Futprep on portpassbahamas.com." and point there.
* The sitemap lists Futprep's page again.
* Unchanged (rule 9): staff PIN logins and screens, /futprep/register and its API rules (open on portpassbahamas.com and a local stack, closed on previews), the owner dashboard, register.futprep.com's code (it still has no DNS record).

## Not in this PR

Bahamas Weddings By The Sea's PortPass page (fix 3, part 2) is its own PR: it touches next.config.ts's 301s, the wedding pages served on both hosts, canonical tags and a "Book on PortPass" link on their domain.

## Checks

* Migrations: none. Env vars: none.
* `npx tsc --noEmit`: clean. Futprep's unit tests (27 files, 173 tests) pass; the full unit run passes apart from the known `repoFiles.static` timeout, which passes alone. Futprep's integration tests run in CI.
* Screens: the pages are the existing Futprep pages, now served instead of redirected; preview link in the PR.
