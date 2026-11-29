# Futprep shareholder pack: report

Asked for through HQ (Bex) for Futprep's shareholders' meeting, about Thursday 3 December: a set of screenshots on TEST data only.

## What it is

A GitHub Actions workflow, **"Futprep shareholder pack (TEST data)"** (`.github/workflows/futprep-pack-screenshots.yml`). It runs only when someone starts it by hand (`workflow_dispatch`). Like the staff screenshot job, it runs the site on its own GitHub runner with a throwaway local Supabase stack, seeds TEST data, takes the screenshots and saves them as the artifact `futprep-shareholder-pack`. Nothing is committed and nothing touches the real database.

Eight screens, each at 375px and at 1440px. Each one is saved as a full page (`…-375.png`, `…-1440.png`) and as one screen's worth framed on the part that matters (`…-viewport.png`):

1. `futprep-pack-01-register-term2`: `/futprep/register`, the three-tap form showing the Term 2 classes (Futprep Lil Kickers and Futprep Kickers).
2. `futprep-pack-02-done-how-to-pay`: the Done screen after registering a TEST child for the whole term by bank transfer, with "How to pay" showing TEST bank details.
3. `futprep-pack-03-account-coming-up`: a signed-in TEST parent's `/account` "Coming up" card (next Saturday, what is owed, the coaches' latest update).
4. `futprep-pack-04-parent-class-updates`: that parent's `/futprep/feed` with the TEST class updates.
5. `futprep-pack-05-coach-posts-update`: a TEST coach on `/futprep/staff/feed`, the TEST class picked and an update written. It is not posted, so nothing is emailed.
6. `futprep-pack-06-coach-roster`: the coach's session roster and attendance with TEST children. The children have no health notes, and the script fails the shot if any child's safety notes are open (rule 3).
7. `futprep-pack-07-ceo-overview`: `/futprep/staff/ceo` as the TEST CEO login.
8. `futprep-pack-08-growth-report`: `/futprep/staff/growth` as the TEST CEO login.

## The TEST data

- `scripts/seed-test-data.ts` and `scripts/screenshots/seed-staff-fixture.ts` are reused as they are. Between them they create the local Futprep, the TEST class with eleven TEST children (no health notes), the TEST coach, CEO and desk logins, two TEST class updates and the growth numbers.
- `scripts/screenshots/seed-futprep-pack-fixture.ts` is new. It runs after those two seeds and changes nothing in them. On the local stack only, it:
  - gives everything a shot can show neutral demo labels: "Player A Demo…", "Parent A Demo…" (`demo-parent-a@example.com`, 242-555-01xx), "Coach Demo", "Head Coach Demo", "Desk Demo", "Assistant Coach Demo" (the first word is never "Demo"; screens that show only a first name take the first word, so they read "Player: Futprep Kickers" and "Hi, Parent."), "Lyford field (demo)", references `FP-DEMO-0001…`, and "Demo Bank" / "Futprep Athletics (demo)", account ending 0000;
  - makes the staff fixture's class Futprep Kickers (two coaches by default), with a short Term 1 running now that Lil Kickers shares, and removes the base seed's two test-only classes;
  - opens Term 2 on both classes (dates from `app/futprep/config.ts`). The prices are constants at the top of the seed and match production: Lil Kickers $340 a term or $34 a week, Kickers $420 or $42. HQ asked for $400 for Kickers; production says $420, and the mismatch is with HQ;
  - logs coaching hours (`staff_work_logs`, 1.5 hours for each of two coaches on every Saturday played) and session plans, so the CEO overview shows real figures;
  - adds a demo parent with a child confirmed in Kickers, for "Coming up" and the class updates. The capture script registers two more demo families on the form, one at each width.
- About the growth report's term: the report covers the term running today, and today (29 Nov) falls before Term 2 starts (9 Jan). The nearest honest option is to make the term now running a short Term 1 (from the fixture's start to the Saturday after next). The report then shows Term 1 as "This term" and Term 2 (9 Jan – 13 Mar) under "Next term: sign-ups so far". No date is faked in app code.
- The staff PIN is generated for each run by the workflow and masked in the log. Only a hash is stored. The parent signs in with a one-time code that the local stack issues.
- The pack seed and the capture script also run `lib/packLocalOnly.mjs` (Security on #309) before any client is created. It refuses, naming the failed check and never printing a URL or a key, when any of these is true:
  - `SUPABASE_URL` is not http(s) on `localhost`, `127.0.0.1` or `::1`;
  - `SUPABASE_URL` contains `supabase.co` or production's project ref;
  - `NEXT_PUBLIC_SUPABASE_URL` is set to an address that is not local;
  - `SUPABASE_PROJECT_REF` is set;
  - `VERCEL_ENV` is `production`, or `VERCEL` is `1`;
  - a key names production's ref, or is a JWT that names a project or was not issued by the local stack (`supabase-demo`).

  An opaque `sb_…` key can't be told apart by its shape, so for those keys the address checks are the guard. Its unit test is `lib/packLocalOnly.test.ts`.
- Every script refuses to start unless `SUPABASE_URL` is a local stack (`lib/localStackOnly.mjs`), and the capture script also refuses any app address other than localhost. Every address is `@example.com` or `@test.portpass.local`, so nothing is ever emailed (`lib/email.ts`).

## How to run it and get the pictures

1. It also runs on any pull request that changes the pack's three files, and the artifact is on that run. To run it by hand, merge first: GitHub can start a `workflow_dispatch` workflow only when the file is on the default branch.
2. GitHub → Actions → "Futprep shareholder pack (TEST data)" → Run workflow (branch `main`). Or run `gh workflow run futprep-pack-screenshots.yml --repo becksthecreator/portpass --ref main`.
3. The run takes about 15 minutes. When it finishes, open the run and download `futprep-shareholder-pack` under Artifacts, or run `gh run download <run-id> --repo becksthecreator/portpass -n futprep-shareholder-pack`.

## Changed files

- `.github/workflows/futprep-pack-screenshots.yml` (new)
- `scripts/screenshots/seed-futprep-pack-fixture.ts` (new)
- `scripts/screenshots/capture-futprep-pack.mjs` (new)
- `docs/ops/STATE.md` (In flight row)
- `docs/briefs/futprep-shareholder-pack-report.md` (this file)

No migration and no app code. Futprep's PIN logins, `/futprep/register` and the staff screens are not changed (rule 9).

## Env var names

`SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_PUBLISHABLE_KEY` (from the local stack), `SCREENSHOT_PIN` (generated for each run), `SCREENSHOT_FIXTURE`, and `SCREENSHOT_BASE_URL` (optional, localhost only).

## Tests

- `npx tsc --noEmit`: clean.
- `node --check` on the capture script: clean.
- `npx vitest run`: 1212 tests passed. One file, `lib/imageProcess.test.ts`, could not load `sharp` because Windows Application Control blocks it on this machine. That is a machine problem, not a code one, and CI runs on Linux.
- The workflow itself could not be run before the merge (see step 1 under "How to run it").

## What may not work the first time

- The roster shot waits for `.coach-roster` and the CEO shot for `.ceo-summary-grid`. If either page shows something else for these logins, that one shot fails and the others are still taken.
- The coach-update shot picks the TEST class by its id in the class list. If the list does not offer that class to a coach login, that shot fails.
