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

The default figures are **calculated** from the night tokens, not shot. The workflow shoots Futprep's staff screens. The default staff screen is not in its pixel compare.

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
