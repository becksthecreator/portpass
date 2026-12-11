# Futprep: the first screen, the steps and the register page — report

Bex said yes on 11 Dec 2026, via HQ. This is a copy and layout change only: no migration, and no new facts. It merges after the homepage draft (#354). Which class a 3-year-old should pick is not in this PR; Alex confirms that on Saturday.

## Futprep's page (/sports-fitness/futprep-athletics)

1. **Futprep on the first screen.** The hero now shows Futprep's crest, on a white tile so it reads on the photo, beside the business's name in large condensed type. Before, it showed only a small crest, which was easy to miss.
   - The hero is shorter: 580px on a desktop (was 620), 540px on a phone (was 560), and the headline is a little smaller.
   - "Register for Term 2" stays fully on the first screen at 1440x900 and 375x812.
   - It keeps the look-B Matchday style.
2. **Ages:** the hero line says "for ages 1½–6", not "1½ and up". Only the Saturday groups are open now.
3. **How it works:** the three steps are Pick a class, Fill in one form, and Pay Futprep directly ("In cash or by bank transfer, for the whole term or each session").
4. **Private sessions:** the button says "Request a private session", since a coach still confirms. It goes to the same place, /futprep/coaches, and stays visible.

## Register (/futprep/register)

- The class picker's line no longer says "Three taps". It now reads: "Pick a class, fill in one form, then pay Futprep directly, by bank transfer or cash at the field."
- **Next to the Register button,** one note on what happens next, saying only what the code does:
  - The next screen shows the reference and how to pay Futprep.
  - A copy comes by email, but only when an email was given.
  - Nothing is paid until the parent pays Futprep directly, and a coach then marks it paid.
  - It doesn't promise a held place. (A pending registration does count against the class's places, but Futprep can cancel it, so the note says nothing about places.)
- **Bug fix:** after a link to Lil Kickers, picking Kickers used to leave the address, the tab title and the header name on Lil Kickers. Now all three follow the class picked, in place, with no reload (`history.replaceState`).
  - The title matches the one the server gives that address.
  - Every other part of the address is kept: the flow, a join link and attribution.
  - This only happens on /futprep/register itself. The return link and the taster page, which use the same form, keep their own addresses.

## Files

- `app/sports-fitness/futprep-athletics/FutprepMatchday.tsx`, `futprep-matchday.css`: the hero, the ages, the steps, the private-session button.
- `app/futprep/register/QuickRegistration.tsx`: the picker line, the note, the address.
- `app/futprep/register/RegistrationForm.tsx`: the address (classic flow).
- `app/futprep/register/page.tsx`, `ProgramBrandName.tsx` (new): the header name follows ?program.
- `lib/registerProgramUrl.ts` and `lib/registerProgramUrl.test.ts` (new).
- `scripts/screenshots/capture.mjs`: `futprep-first-screen-{375,1440}`.
- `docs/ops/STATE.md` and this report.

No migration. No env var. No API or data change.

## Tests

- `npx tsc --noEmit` is clean.
- The new unit tests and the Matchday tests pass (16).
- Screens: before shots are from the live site, after shots from the Vercel preview, at 375 and 1440.
