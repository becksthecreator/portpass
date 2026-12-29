# Futprep's dashboard in its own page's look

29 Dec 2026. Bex, via HQ: Futprep's owner and staff screens should look like Futprep's page (look B "Matchday"). Bex saw the screens at 375px and 1440px on 29 Dec and said he likes the look. That approves the look, not the merge.

## What changed

* **Owner screens** (`/business/futprep/...`): they use the existing owner look (`OwnerThemeFrame`, from #384), with `futprepOwnerTheme()` in `lib/ownerTheme.ts`. `ownerLookOf()` picks it by the slug `futprep`. `db/ownerLook.ts` now reads the slug.
* **Staff screens** (`/futprep/staff/...`): the new `app/futprep/staff/layout.tsx` wraps them in the same frame.
* **Colours**: taken from look B on Futprep's page (`futprep-matchday.css`). The ground is black `#121212`, text is bone `#F2EFEA` and muted text is stone `#A8A194`. Links are pink `#F06A9A`, and primary buttons are `#D6336C` (hover `#B81F55`). Every text pair passes AA on its ground (`lib/ownerTheme.test.ts`).
* PortPass's own header and footer stay PortPass's. So do Billing, emails and admin.

## Per-look values, with main as the fallback

The owner look CSS now reads four optional variables. A look sets them only when it needs them. Each `var()` falls back to main's exact number, so a look that doesn't set them stays the same as main:

| Variable | Futprep | Fallback (main) | From |
|---|---|---|---|
| `--ot-heading-tracking` | `.005em` | `-.005em` | Futprep's page headings |
| `--ot-heading-words` | `.12em` | `normal` | **Not on Futprep's page.** I added it so "Futprep overview." keeps a visible space at 62% width. |
| `--ot-section-heading-size` | `26px` | `1.1rem` | So "MONEY" and "ATTENDANCE" read at that width |
| `--ot-section-heading-tracking` | `.02em` | the heading tracking | Futprep page's smallest condensed type |

Tyra's look doesn't set them. The workflow shoots Tyra's look on main and on this branch and compares the two pixel by pixel.

## Registration-link card on the night theme: this also changes the default staff screen

`staff.css` gives `.registration-share-card` a pale green ground (`#e9f8f5`). On the night theme, the light text then sat on that pale ground and could not be read. Three rules in `app/globals.css` now give the card the night tint, line and text colours. These rules apply to **every** night staff screen, not only Futprep's. A business with no look gets the default night staff screen, and that screen changes too.

Contrast of the card's text on its ground:

| Text | Main today | Default after | Futprep after |
|---|---|---|---|
| Heading and link | 1.03:1 | 12.66:1 | 11.02:1 |
| Muted line | 2.03:1 | 6.42:1 | 4.93:1 |
| Copy button | n/a | 5.04:1 | 4.62:1 |

The card renders only on `/futprep/staff/admin`, which on this branch is always inside Futprep's look. So the default night card is shot by taking the look off that screen in the page (`staff-registrations-default`). All the figures above are now **measured** from the rendered page's computed colours, on main and on this branch, and they match the calculated ones.

## Which staff screens the look covers

`app/futprep/staff/layout.tsx` wraps every screen under `/futprep/staff`: 27 pages, sign-in, join and change password included. I meant it that way: Futprep's staff meet one look from sign-in on. If Bex would rather keep sign-in and join in PortPass's colours, that's a small change to the layout.

Screens shot at 375px and 1440px, main and branch, with TEST data:
* owner: home, registrations, payments, one request, account;
* staff, signed in as the TEST CEO: CEO home, registration desk, payments, one request, change password;
* staff, signed in as the TEST coach (no medical view): coach home, my days, my times;
* signed out: sign-in, sign-in after a wrong password (an account that doesn't exist, tried once), and join (with the seed's TEST invite, so the form shows);
* the registration desk with the look taken off, for the default card.

The TEST coach has no coach profile, so my days and my times show their "not linked to a coach profile yet" state, the same as on main. A coach screen that shows a child's health, allergy, medication or emergency detail fails the run.

## Field, error and link contrast

Measured from the rendered page's computed colours (`futprep-look/contrast-<label>.txt` in the artifact). Calculated figures are marked.

| What | Sits on | Futprep look | Main today |
|---|---|---|---|
| Field text `#F2EFEA` | field surface `#252525` | 13.37:1 | 15.01:1 |
| Field text | page ground `#121212` | 16.33:1 (calculated) | 16.58:1 (calculated) |
| Field edge (sign-in, join, search) | field surface | 5.98:1 | 7.62:1 |
| Field edge (change password and other staff forms) | field surface | 1.50:1 before the fix, 5.98:1 after | 1.29:1 |
| Placeholder (join, search) | field surface | 5.98:1 | 7.62:1 |
| Error text `#FFB4A8` | error box `#3A1C1C` | 9.06:1 | 9.06:1 |
| Pink link `#F06A9A` | page ground `#121212` | 6.45:1 | 9.11:1 (blue link) |
| Pink link | surface `#252525` | 5.28:1 (calculated) | n/a |
| Main button label, sign-in and join | its button | **3.19:1 at efa4c55 → 4.62:1** measured (white on `#D6336C`) | 5.41:1 measured (dark on `#FF4A86`) |
| Every other main button label shot | its button | 4.62:1 or more, measured (32 labels) | logged |

**Fixed after HQ's read of efa4c55:** on sign-in and join, `.futprep-theme` keeps its own pink button `#FF4A86`, and the look's rule turned its label white: 3.19:1. I had wrongly said nothing failed AA, because no button label was being measured. In the look, that button now takes the look's button colour, as on every other screen. On hover it still takes the look's hover colour. Those two pages' eyebrow now uses the look's pink link colour instead of PortPass's teal. Both rules sit inside `.owner-theme` (the pixel compares are still identical), and a test checks them.

**The capture now measures every main button** (`.primary-button`, `.preq-btn.is-primary`, `button[type=submit]`, visible and enabled) against its own background on every screen it shoots. **On the branch, a label under 4.5:1 fails the run.** On main it is logged only.

**Also fixed in this PR:** `staff.css` gives the fields on change password, and on about a dozen other staff forms, a `--line` edge. That edge is under 3:1 on the night ground: 1.50:1 in the look and 1.29:1 on main. One rule in `owner-theme.css` gives fields inside the staff workspace the muted edge (5.98:1). It is scoped to `.owner-theme .staff-workspace`, so owner screens, and Tyra's, are unchanged. A test checks the rule.

## The mark

On the owner home, the business's logo sits on a white tile (`.owner-brand img { background: #fff }`), so a black mark reads on the black ground. The tile shows only when the business has a logo. The look never recolours or tints the mark.

The logo file live Futprep has set is a crest with pink in it. The club's rule is an all-black flamingo. The logo is a separate setting on the business, so this PR changes nothing about it.

## Folded in from the #384 review notes

* The owner look's hover rule now has the same guard as the other rules, so it never reaches PortPass's header, footer or the staff workspace bar. A test checks that the guard covers `:hover`.
* `.preq-btn.is-danger` takes `border-color: var(--ot-link)`, so the danger button keeps a visible edge on the dark ground.

## Screenshots and checks

* The `owner-theme-screenshots` workflow (TEST data, a throwaway local Supabase, never the live database) shoots three sets and compares each one pixel by pixel:
  * the owner screens with no look, on main and on this branch;
  * Tyra's look, on main and on this branch;
  * PortPass's header and footer on Futprep's screens, on main and on this branch.

  The last run on the approved look found every compare identical: 10, 10, 20 and 28 screens. The shots are at 375px and 1440px.
* `capture-futprep-look.mjs` reads its fixture file only by its fixed name. It checks the slug and the request id, and the label must be `main` or `branch`. It builds no RegExp, file path or shell command from argv or env. `compare-no-theme.mjs` checks the folder and labels against fixed lists.
* On the throwaway stack, org id 1 is a different business. The seed puts the TEST staff login on org 1, because `app/futprep/staff-auth.ts` hard-codes it. The TEST owner and the TEST payment request go on Futprep, found by its slug.

Look only. No change to sign-in, roles, data, RLS, Billing, email or admin. No migration and no new env vars. The screenshot scripts read `SCREENSHOT_BASE_URL`, `SCREENSHOT_PIN`, `SCREENSHOT_FIXTURE`, `NO_THEME_LABEL` and `FUTPREP_LABEL`, and the seed reads `SUPABASE_URL` and `SUPABASE_SECRET_KEY` for the throwaway local stack only. All are set inside the workflow.
