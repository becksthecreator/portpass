# PortPass: where things stand

The page both sides read first: Claude Code in this repo, and the Beckford HQ project, which reads it from GitHub. `/handoff` keeps it true. Env var names only: no values, keys, emails, phone numbers or children's details.

## Live on production
| Feature | PR | Merged |
| --- | --- | --- |
| The public price list is off the site (Bex, 23 Nov: "hide the old prices"): /pricing, its share card, /business and /apply say priced per business, first look free; `pricing_plans` and invoicing untouched | #286 | 23 Nov |
| Brief 34, children's data locked: every Futprep staff action (sessions, coaches, private sessions, Team, classes, login links) reads and writes Futprep's rows only; emergency contact and pickup only for the medical view, and for coaches on the session's own day (logged); one child's balance reads every payment | #217 | 17 Oct |
| Growth plan week 1 ([report](../briefs/growth-week1-report.md)): the plan cards list only features with a screen (migration `202610270003`, live), and /pricing carries the Marketplace attribution rule | #234 | 17 Oct |
| Each PortPass invoice carries the agreement version it was raised under, on its PDF and the Admin invoice page (migration `202610270002`, live) | #235 | 17 Oct |
| Billing rehearsal: `.github/workflows/billing-rehearsal.yml` plays the billing chain end to end on TEST data on every PR to `main` (about 3 minutes; draft, send refused without bank details, sent, part paid, paid, PDFs in the artifact) | #233 | 17 Oct |
| WeddingWire widgets from a member ID and three switches, never stored HTML (migration `202610270001`, live) | #185 | 17 Oct |
| PortPass Market (brief 25 B–D): the public Market, orders through payment requests, PortPass Points (a ledger only) | #196, #199, #207 | 11–12 Oct |
| Term 2 ready: the last place in a class goes to one child (one locked database call, `create_registration_within_cap`), desk balances read every payment, Futprep's doors open Futprep's classes only | #200, #203, #216 | 12 Oct |
| Rule 3 (review of #216): Futprep's lookups by reference code (parent lookup, finish registration, join after a taster) find Futprep's registrations only; `futprepOrganizationId()` by slug alone, no name-match fallback | #222 | 12 Oct |
| Rule 3 (audit 1, 3, 4): Futprep's desk reads Futprep's registrations only, notes behind the medical permission, pickup and emergency details out of lists and the CSV | #205 | 12 Oct |
| One Mind: `docs/ops/STATE.md`, `/handoff`, Ponytail and shipping skills, the 19 Nov launch checklist | #198 | 12 Oct |
| PortPass Market sellers: verification ("Made in The Bahamas"), always-on storefronts, Admin → Market | #184 | 11 Oct |
| Futprep reset: Term 1 closed to new families, Term 2 opens 19 Nov, owner dashboard, three-tap registration, Flamingo Night | #191–#195 | 11 Oct |
| Futprep private sessions: emails and log lines, 30 and 60 minutes from the database, FP-S references, coach working days, `/futprep/book` | #186–#189 | 8–9 Oct |
| Harbour Motion (M1–M5) and the AA hero lede | #168, #175, #178–#182 | 6 Oct |
| Hardening: scrypt staff PINs, `npm ci`, gitleaks fails on any error, planner limit | #169, #171, #172, #174 | 6 Oct |
| Security Phase 1: fail-closed secrets, RLS on every table, sign-in limits, headers (CSP report-only), zod on public routes, alerts, backup docs | #150–#154, #156, #157, #165, #166 | 5–6 Oct |
| Repo agents and commands in `.claude/` | #148, #167 | 5–6 Oct |
| Phase 1 close-out: booking requests, page checklist, phone photos, Admin → Phase 1, the end-to-end run | #142–#147 | 5 Oct |
| Public site from the data, sign-up, Get paid, registration for any business, `/demo` | #132–#139 | 4 Oct |
| Payment requests and reconciliation (cash and bank transfer only) | #124 | 1 Oct |
| Drops / Shop Bahamian pre-orders | #120, #122 | 1 Oct |

## In flight
Previews are `https://portpass-git-<branch, / as ->-port-pass.vercel.app`, behind the Vercel sign-in.
| Branch | PR | What's left | Waiting on |
| --- | --- | --- | --- |
| `feat/pentest-program` (8 Dec, the pen test) | #335 (draft) | The pen test of `main` (2ccfe33e): four code reviews, an automated attack run in CI (`scripts/security/pentest-run.mjs`, `.github/workflows/pentest.yml`, TEST data on a local stack) and read-only production checks. 23 findings ranked in `docs/security/pentest.md`: 3 High (a Futprep reference code alone completes a fast-added registration, which is all 18 live ones; a draft or suspended business sends payment requests; desk payments are saved twice), 9 Medium. The attack run stays red until findings 2 and 4 are fixed. No migration, no env vars | Antonio: which fixes go ahead, given the no-PRs-until-the-fifth-invoice rule |
| `feat/contact-preferences` (4 Dec, part 1 of Bex's contact rules) | (this PR) | One phone number per PortPass account: sign-up says "That number is already on another PortPass account. Sign in to that account or use another number." before a code is sent, and a sign-in never fails over it (the taken number is just left off). Families sharing a number on registrations and bookings are untouched. Every stored email is trimmed and lower-cased: seven write paths fixed, plus a database trigger on every email column. Google sign-in already lands on the same account for the same email (no change). Migration `202610280019_one_phone_per_account_and_lowercase_emails.sql`. No env vars. Part 2 (offers and news opt-in) follows in its own PR | Bex decides which of the two accounts sharing a number keeps it (by profile id in the report); the migration stops until then. Then Bex's OK to apply it, Security, Bex's yes |
| `feat/site-hide-features` (3 Dec, website clean-up part B, on top of part A, Bex approved) | (this PR) | Takes off the site what isn't running. Removed: PortPass Market (/market, /sell, /order and Admin -> Market; /market, /sell and /order/* still redirect home), the old /organizations/<id> page, Admin -> Phase 1, /sports-fitness/notify, /own/kit and the unused HomeHero. Switched off, code kept: Shop, Member Pass and Perks, one flag each in `lib/hiddenFeatures.ts` (out of menus, the home page, the sitemap and the app shortcut; their public pages answer 404 and are noindex). The Browse menu, search and a section's chips list only sections and subsections with a live business. The footer and the Browse menu no longer name Shop Bahamian. Home "Open now" lists every live business again, Bahamas Weddings By The Sea included (linked to its own domain), never the demo. No migration, no env vars | Security, then Bex's OK |
| `feat/site-copy-cleanup` (3 Dec, website clean-up part A, Bex approved) | (this PR) | The public words match what PortPass does. Home: "Book local businesses across The Bahamas", customers pay the business directly by cash or bank transfer, "Add PortPass to your phone", and the business band says "A new set of eyes for your business". /pricing is quotes only: no list prices, no share of revenue, plain step cards. Kanoo is gone from the words and is no longer offered in Payments settings (no business had chosen it). /privacy says a founder finds businesses by hand and never scrapes (policy v4). /about is a tech company whose first product is the booking page. No ticket or pass mock-ups, no OWN Conference eyebrow, no em dashes in sentences. Home sections are visible before you scroll (light fade only). "For business" goes to /business in the header, footer and phone menu, and /business ends with "Book a free First Look". No migration, no env vars | Security, then Bex's OK |
| `fix/class-updates-suspended-demo` (30 Nov) | (this PR) | Security & QA's follow-up to #322: a suspended business can't post class updates (403, nothing saved), and the demo business posts but never emails anyone ("Demo: nothing was sent", rule 4). The other half of the follow-up, refusing cross-site changes on /api/business/*, comes once #323's `lib/auth/sameOrigin.ts` is on main (one more path in its list). No migration, no env vars | Security, then Bex's OK |
| `fix/business-api-cross-site` (30 Nov) | (this PR) | Security & QA's second half of the #322 follow-up: a change to any My business API (/api/business/*) sent from another site, riding the business team's PortPass cookies, is now refused in middleware (403), the same check the Futprep staff APIs got in #323. The business's own screens are unchanged. No migration, no env vars | Security, then Bex's OK |
| `feat/futprep-owner-as-ceo` (30 Nov) | (this PR) | A founder signed in to PortPass as platform owner, with the authenticator and the 12-hour admin window open, can use Futprep's staff screens as its CEO when no staff PIN is signed in (a PIN always wins). They can't switch anyone's medical view, give a login or set a PIN, and never see children's health or emergency details there: the registration page links to the logged reveal in /admin instead. Their changes are recorded as "PortPass owner (name)", each one also as `futprep.owner_api` with their user id, and their first visit in each window as `futprep.owner_entered` on /admin/security. Changes to the Futprep staff APIs from another site are now refused in middleware. No migration, no env vars. | Security, then Bex's OK |
| `feat/class-updates-any-business` (30 Nov, for Tyra's Tutoring by January) | (this PR) | Class updates for any business, not just Futprep: My business → Class updates (owner, admin or staff) writes to one class; everyone confirmed in it gets it by email (one each, PortPass's plain email naming the business, at most 3 emailed updates a class an hour) and reads it at /&lt;section&gt;/&lt;business&gt;/updates after signing in with the email they registered with. Same table and rules as Futprep's feed (`db/classFeed.ts` now takes the business's id; without one it is Futprep's, so Futprep's screens are unchanged). Every read and write is scoped to the business in the path. No migration, no env vars | Security, then Bex's OK |
| `fix/futprep-first-login-ceo` (30 Nov) | (this PR) | Futprep's one-time first login (/futprep/staff/login while no login exists, a PortPass platform owner with the second step only) is now made as CEO, not admin: only a CEO login can make a CEO login, so an admin first login left Alex unable to ever be CEO. The door still shuts for good once any login exists. No migration, no env vars | Security, then Bex's yes before the 1 Dec setup |
| `fix/futprep-lookup-quick-dob` (30 Nov) | (this PR) | The quick form at /futprep/register asked for an age, so the stored birthday was the 1st of a month and a parent's "check my registration" lookup (code + real birthday) said not found. It asks for the child's birthday now (a date field); the server already took one. Older cached pages that still send an age keep working. No live registration was affected (none came through the quick form yet). No migration, no env vars | Security, then Bex's OK, before registration opens 7 Dec |
| `feat/parent-texting` (texting parents, phase 1, 29 Nov) | (this PR) | "Message parent" beside each parent on the coach class list and the admin registration desk: pick a ready-made message (running late, cancelled, reminder, payment reminder, or just say hi), edit it, and WhatsApp or Text opens the staff member's own phone with it filled in; they press send. PortPass sends nothing. Messages carry only names, class, day, time and place, never health details or amounts (`lib/parentMessages.ts`). Coach workspace shows an install card, and the home-screen icon gets a "Futprep staff" shortcut (`app/manifest.ts`). No migration, no env vars; the opt-in tickbox (a migration) and automatic sending (phase 2) wait for Bex | Security, then Bex's OK |
| `fix/futprep-staff-nav-375` (Futprep shareholder readiness, fix F5, 29 Nov) | (this PR) | The Futprep staff pages' top menu ran off the right edge of a 375px phone (found by the shareholder pack run on #309). It now wraps inside its bar, each link whole and at least 40px tall, and the bar is not sticky on a phone. CSS only (`app/staff.css`), no migration | Security, then Bex's OK |
| `fix/futprep-email-how-to-pay` (Futprep shareholder readiness, fix F1, 29 Nov) | (this PR) | The Futprep "registration received" email now says how to pay (cash, or bank transfer with Futprep's own bank details and instructions from its payment settings, the same lines as the register page's Done screen), with "You pay Futprep directly". No migration; F2 in the same PR: the five-step form, the return link and the private-session email read the same settings, and the bank account typed into the code is removed | Security, then Bex's OK |
| `fix/privacy-bahamaslocal` (Bex, 27 Nov: outreach also uses the BahamasLocal directory) | #305 | Privacy Policy v3 (27 Nov): names the BahamasLocal directory (bahamaslocal.com) among the sources of business contact details for invitations, only the details a business publishes for itself. v2 keeps its 1 Oct date. #276 becomes v4 | Security, then Bex's OK |
| `feat/home-front-door` (home page front door, option B "more realism", picked by Bex 24 Nov) | #301 | Section 1 is the front door with the Futprep training photo, the Bahamas Weddings By The Sea couple photo (Bex approved) and the demo payment screen, option B's every-business line, the owner link to /apply, and the every-business title and description (layout, manifest, share image). No migration | Security, then Bex's OK |
| `feat/first-look-pages` (Site Design's First Look pages, Bex's OK 24 Nov: pre-ads items 3 and 5) | #304 | /apply is "Your free First Look" (ticket, example scorecard, DM FIRST LOOK; the form, its fields and POST unchanged); /pricing's three steps are stamped tickets (words unchanged, no prices); /business's hero gets the booked ticket and the "Boarding" board, and its buttons say "Book a free First Look". Shared kit in `app/_components/ticket/`. No migration | Security, then Bex's OK |
| `fix/pre-ads-site` (Site Design's pre-ads audit, 24 Nov: items 4, 6, 7) | #303 | Body text in Inter on every page (the base `body` rule said Arial, so sign in, sign up, /apply, the demo and the 404 fell back); the footer names every kind of business, as text where a section is hidden, with "List yours →" to /apply; the 404 gets its own description and share text, `noindex`, and no links to hidden sections (they were 404s or off-site redirects). No migration | Security, then Bex's OK |
| `feat/payments-ledger-core` (PortPass Payments, PR 1 of 6: the ledger core; design note `engineering-payments-ledger-design.md`) | (this PR) | Double-entry, append-only ledger (accounts, transactions, entries; the database refuses unbalanced, edited or deleted lines), idempotent posting, balances as sums. **Behind `PAYMENTS_LEDGER`, off in production; no real money moves.** Migration `202610280011_payments_ledger.sql`: apply only on Bex's OK. CLAUDE.md rules 1 and 2 are unchanged until Antonio edits them | Security & QA review; Bex's OK to apply 0011 and merge |
| `fix/futprep-links-out-2` (Lighthouse on /futprep/register: best practices 0.93, 24 Nov) | #297 | The Futprep pages still on PortPass (forms, family lookup, class updates, staff screens) link straight to futprep.com with plain links, not to addresses that redirect there; a prefetched redirect was logging a CORS error. `lib/futprepLinksOut.static.test.ts` keeps it that way | Bex's OK (given) |
| `feat/register-v4-data` (FutPrep register V4, PR 1 of 3: data and routes) | #295 | `GET /api/futprep/places` (places left per open class, counts only, cached 30 s); `GET /api/futprep/calendar/<class>/<term>` (the term's scheduled sessions as a calendar file, no personal data); the quick form takes an exact `childDob` (the class's age rule still checked). No migration, no screen change | Bex's OK |
| `fix/futprep-cap-gaps` (the two capacity gaps left open by the reviews of #200-#222) | #293 | Migration `202610280010_cap_on_class_move_and_one_taster.sql`: a desk move to another class goes through `move_registration_within_cap` under both classes' locks and is refused when the new class is full (nothing else in the edit is saved); a status change re-checks the child's class under its lock; a taster takes a per-business lock first, so one child can't get tasters in two classes at once. Apply the migration with Bex's OK before merging | Bex's OK to apply 0010 and merge |
| `fix/business-export-order` (the business export failed for every business; two link tokens left out) | #287 | Four exported tables have no `id` column, so ordering by `id` failed the export; they now order by their own key. `drops.followers_token`, `reservations.receipt_token`, a parent's `booking_requests.notes` (rule 3) and `audit_log.ip` are left out. STATE's In flight table cleared of merged PRs | Bex's OK (given) |
| `chore/graphify` (brief 30) | #190 | Nothing; CI green. Parked by the growth plan | The fifth paid invoice |
| `chore/csp-enforce` (brief 26) | #183 | #185 is in; rebase on `main`. Parked by the growth plan | The fifth paid invoice |
| `claude/epic-pascal-exee2o` (lint in CI) | #176 | Rebase on `main`, re-run CI (green on 6 Oct). Parked by the growth plan | The fifth paid invoice |

**19 Oct 2026: PortPass is sports, fitness and gyms only.** Weddings, Venues, Tours, Entertainment, Food & Drink, Services and Shop are hidden in Admin → Sections; PortPass Market, Drops and orders redirect home on portpassbahamas.com; the wedding pages redirect to Bahamas Weddings By The Sea's own domain, which renders it through `/sites` (the business stays published for that, unlisted from the directory and filtered out of search). No code was deleted: each section comes back by un-hiding it and deleting its redirect lines in `next.config.ts`. This PR is the one exception to the no-PRs rule below.

**The growth plan of 16 Oct ("cash first, in the wedge") says no new PRs until the fifth paid invoice.** Week 1's builds are merged (#185, #233, #235, #234). Also parked by it: brief 35 (#232), the Hermes link (#226), the BWS domain plan.

## Briefs
| No. | Title | Status | Report |
| --- | --- | --- | --- |
| 19 | Phase 1 close-out | merged | none |
| 20 | CLAUDE.md, agents, commands | merged | none |
| 21 | Security hardening, Phase 1 | merged | none (`docs/security/`) |
| 22 | Harbour Motion | merged | none (`docs/motion.md`) |
| 23 | Agents from everything-claude-code | merged | none |
| 24 | Hardening follow-ups | merged | none |
| 25 | PortPass Market, Phase 1 | merged (A–D) | none (in the PR bodies) |
| 26 | Enforce the CSP | held | none |
| 27 | Futprep reset | merged | [brief27](../briefs/brief27-futprep-reset-report.md) |
| 29 | Private sessions | merged | [brief29](../briefs/brief29-private-sessions-report.md) |
| 30 | graphify | held | [brief30](../briefs/brief30-graphify-report.md) |
| 31 | Staff logins: one person, one login, one role | building | none yet |
| 33 | One Mind: STATE.md and `/handoff` | merged | [brief33](../briefs/brief33-one-mind-report.md) |
| 34 | Lock children's data before launch | merged | [brief34](../briefs/brief34-child-data-lock-report.md) |
| none | Growth plan, week 1 (the 16 Oct plan's Claude Code pieces) | merged | [growth-week1](../briefs/growth-week1-report.md) |

Briefs 28 and 32 have left no trace in this repo; their status is in the HQ project.

## Waiting on Antonio
- **First: `register.futprep.com`.** Futprep's forms work on portpassbahamas.com for now (#289); when futprep.com's DNS can be reached, add a CNAME `register` to Vercel, add the domain to the Vercel project and `https://register.futprep.com/**` to Supabase's auth redirect URLs, then set `FUTPREP_FORMS_ON_PORTPASS` to false. (`CRON_SECRET` is set: the Saturday attendance nudge ran on 21 Nov.)
- **Emails:** a new `RESEND_API_KEY` has been set since 16 Nov, but no email has been sent since (the two attendance nudges on 21 Nov were skipped: no staff logins after the 20 Nov wipe). The first real send to a founder proves it.
- **Before the first invoice (growth plan week 1), all clicks, no code:**
  - `PORTPASS_FROM_EMAIL` on a verified Resend domain (done: set, domain verified);
  - `RESEND_WEBHOOK_SECRET`;
  - the four bank details in Admin → Settings (bank, account name, account number, branch). No invoice can be sent until all four are in;
  - Futprep owner access;
  - the agreement text v1.0, with its version typed on each billing account;
  - confirm the attribution wording on /pricing. The reviewer noted "came through your PortPass page" also covers customers a business sends to its own page;
  - say whether quotes and /pricing should read "no VAT charged". PortPass is not VAT-registered (Antonio, 17 Oct); /pricing still says "Prices are in BSD."
- **First-admin doors (#206, 19 Nov):** on both desks, "Create the first account" now opens only for a signed-in PortPass owner with the admin second step; anyone else gets a 404. The Wedding Desk's one login (12 Oct) is Antonio's. Antonio asked on 19 Nov to wipe every staff and admin login and start over; that waits on his OK to the exact list.
- #197 (brief 31 A): answer its four questions; nothing is switched until then.
- Futprep: make an owner (Admin → People); until then nobody can open `/business/futprep`.
- Futprep data: offerings 1 and 2 still show Term 1 dates; staff logins have no emails.
- **Futprep Term 2 (16 Nov, feat/futprep-term2):** migration `202610270004_futprep_term2_schedule.sql` was applied to the live database on 16 Nov with Antonio's OK (before it, Term 2 ended 20 Mar, charged $300/$420, had a 12 Dec taster and opened on 19 Nov). It sets 9 Jan–13 Mar, $340/$420, taster = free Kickoff Day 19 Dec, opening 7 Dec, and adds Juniors and three Fundamentals classes unlisted (Juniors proposed, Fundamentals field not confirmed). Weekly fees are set to a tenth of the term price; confirm or switch weekly payment off.
- The other brief 21 dashboard switches in `docs/security/README.md` (all unticked on `main`): `RESEND_WEBHOOK_SECRET`, `BACKUP_HEARTBEAT_SECRET`, Supabase OTP and session limits, the two firewall rules, bot protection, the restore drill.

- **Futprep off PortPass's public pages (19 Nov, feat/futprep-links-out, not merged):** Antonio asked to keep Futprep as one card that sends families to futprep.com. Its page, class pages, registration, camps, taster and booking redirect there; staff PINs, /futprep/my, /business/futprep and the APIs stay. The Christmas camp has no registrations.

- **register.futprep.com (19 Nov, feat/register-futprep-domain, stacked on #258, not merged):** futprep.com's Register and Book buttons go to register.futprep.com, which serves Futprep registration, the taster, booking, camps, /futprep/my, /futprep/feed and sign-in; anything else goes to futprep.com, staff back to PortPass. Needs, after 23 Nov: the DNS record, the domain in Vercel, and the address in Supabase Auth's redirect URLs.

## Known issues
- **Public repo, private files (19 Nov):** client documents (`.docx`, `.pdf`), a WhatsApp export and two local HTML calculators sat untracked in the repo root of one PC. None was ever committed (checked across every branch). `.gitignore` now keeps root-level `.docx`, `.pdf`, `whatsapp-export/` and those files out. Antonio: move them to a private folder outside the repo.
- **Look book briefly public (20 Nov), accepted:** an early commit on #265's branch briefly held Site Design's FutPrep Look Book Draft 1 (no children's data, no photos of children) in this public repo, for about 15 minutes; it was removed and Antonio accepted it. Since then look books live only in the private Storage bucket `lookbooks`, `.gitignore` keeps `/private/` out, the guard test (#266) fails any such file, and screenshots of private pages go to the shared notes folder, never GitHub.
Ponytail audit, 11 Oct (15 findings, in the brief 33 PR). The top five are fixed: 1, 3 and 4 by #205; 2 by #200 (migration `202610220001`, applied live 12 Oct); 5 by #203; brief 34 (#217) closed what they left of 1, 4 and 5 (who sees what: `docs/briefs/brief34-child-data-lock-report.md`). Findings 6, 7 and 9 (sign-in) have their own PRs; 8 and 10–15 are not fixed.

Left open by the reviews of #200, #203, #216, #217 and #222 (not fixed):
- Promoting a child from the waitlist (`db/staff.ts` `updateFutprepRegistration`) and the business "Confirm the place" button (audit 10) count and then write without the class lock; moving a cancelled row back to pending has no cap check. Being fixed in #220.
- `db/coaches.ts` keeps `if (!organizationId)` guards that are dead now `futprepOrganizationId()` throws instead (#222). Its rows by id alone are Futprep-only since #217.
- Still unpaged: `listProgramPnl`'s payments (`db/coachPay.ts`) and the private sessions inbox's payments (`listPrivateSessionRequests`, every business's). The rest of the desk's reads are paged since #223.


Launch checklist for 19 Nov: `docs/ops/launch-checklist-19nov.md` (12 fail, 6 unchecked). Also deferred:
- The CSP keeps `'unsafe-inline'` and is report-only until #183.
- 91 signed-in API routes still take bodies without zod; `lib/api/body.static.test.ts` lists them and can only shrink.
- Lint is not in CI (#176); 35 warnings remain.
- The owner dashboard's "Collected" counts payment requests only; Term 1's desk payments are not in it.
- A coach accepting a private session on production is untested (it needs a staff PIN sign-in).
- `wedding_site_settings` keeps three read-only generated `*_html` columns (from `202610270001`) until a follow-up migration drops them; nothing reads them now #185 is deployed.
- The plan cache key in `db/pricing.ts` carries `202610270003`: the next migration that changes `pricing_plans` must bump it, or /pricing keeps the old plans until someone saves a price.
- The billing chain has run only in the rehearsal, never in production: no billing account, no invoice yet.

## Last updated
23 Nov 2026, by Claude Code (PR #217, brief 34, merged with main). Other rows as of their own dates.
