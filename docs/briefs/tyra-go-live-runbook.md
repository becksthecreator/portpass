# Tyra's Tutoring: go-live runbook

For HQ, on Bex's yes, 28 Dec 2026 (tandem job 19). Nothing here has been applied to live. Bex publishes; nobody else does.

This takes Tyra's Tutoring and Success Center (`tyras-tutoring`, org 13 on live) from today's draft to a page whose BGCSE Biology class can be registered for. It builds on #344 (`feat/term-price-per-month`), which must be merged, or at least deployed, before step 6. That is the code that shows "$400 a month · 4 months ($1,600)".

**How to run it.** Run each `sql` block below in order, one block at a time, in the Supabase SQL editor or through the Supabase connector. Every change block is followed by a check block, and the check must give the answer written under it before you go on. The change blocks find the business by its slug, never by a number, and are safe to re-run: a second run changes nothing.

**Dry run.** The workflow `.github/workflows/tyra-dry-run.yml` starts a throwaway local stack and seeds a copy of the draft as it is on live today (`scripts/screenshots/seed-tyra-dry-run.ts`). It then runs **these same blocks, read out of this file**, publishes on that stack only, and screenshots the page and the register form from start to Done at 375 and 1440. Its run is recorded at the end of this file.

What live looks like today (read-only check, 28 Dec): the org is a draft and unpublished; offering 123 (`bgcse-biology-mastery-programme-2027`) is `per_term` 160000 with no link (`action_url` empty); there is no class and no term; the price-unit check has no `per_month`.

## Step 1: migration 0029 (lets a price be "per month")

Apply `supabase/migrations/202610280029_offerings_price_per_month.sql` from #344 as a migration (HQ: `apply_migration`, name `offerings_price_per_month`). It is the same SQL as this block. It only widens the check, so every existing price stays valid.

```sql
-- step 1: change
alter table public.offerings drop constraint if exists offerings_price_unit_check;
alter table public.offerings add constraint offerings_price_unit_check
  check (price_unit in ('per_session', 'per_term', 'per_month', 'per_hour', 'per_day', 'per_person', 'per_child', 'from'));
```

```sql
-- step 1: check (expect: true)
select pg_get_constraintdef(oid) like '%per_month%' as per_month_allowed
from pg_constraint where conname = 'offerings_price_unit_check';
```

## Step 2: the class

The class's slug must equal the offering's slug, because that is how the page matches the class card to its term. A class's slug comes from its name, so the name says "Programme". The ages are a **placeholder (13 to 19)** until Tyra gives them. The form refuses a date of birth outside the range, so a range that's too narrow would turn real students away. Location is "Online", as her own page text says.

```sql
-- step 2: change
insert into public.programs (organization_id, slug, name, program_type, audience, is_public, age_min, age_max, coed, location, day_of_week, start_time, end_time, capacity, active)
select o.id, 'bgcse-biology-mastery-programme-2027', 'BGCSE Biology Mastery Programme 2027', 'term', 'children', true, 13, 19, true, 'Online', 'Friday', '5:00 PM', '7:00 PM', 10, true
from public.organizations o
where o.slug = 'tyras-tutoring'
  and not exists (select 1 from public.programs p where p.organization_id = o.id and p.slug = 'bgcse-biology-mastery-programme-2027');
```

```sql
-- step 2: check (expect one row: Friday, 5:00 PM, 7:00 PM, 10, Online, 13, 19, true)
select p.day_of_week, p.start_time, p.end_time, p.capacity, p.location, p.age_min, p.age_max, p.active
from public.programs p join public.organizations o on o.id = p.organization_id
where o.slug = 'tyras-tutoring' and p.slug = 'bgcse-biology-mastery-programme-2027';
```

## Step 3: the term (fee $1,600, no weekly fee, dates, registration window)

Term fee 1600 (160000 cents), weekly fee blank (0, so the form offers no weekly plan), 22 January to 30 April 2027. Registration opens and closes as her page says: 14 December 2026 to 18 January 2027, Nassau time. The open date has already passed, so **registration is open as soon as Bex publishes**. To open it later, change `registration_opens_at` here (see "Publishing with sign-up closed until the ages arrive").

Good Friday is 26 March 2027, one of the 15 class Fridays. If Tyra won't teach that day, add `break_dates = array['2027-03-26']::date[]` once she says so. It is not set here.

```sql
-- step 3: change
insert into public.program_terms (program_id, name, start_date, end_date, weekly_fee_cents, term_fee_cents, registration_fee_cents, active, registration_opens_at, registration_closes_at)
select p.id, 'January to April 2027', date '2027-01-22', date '2027-04-30', 0, 160000, 0, true,
       timestamptz '2026-12-14 00:00:00-05', timestamptz '2027-01-18 23:59:59-05'
from public.programs p join public.organizations o on o.id = p.organization_id
where o.slug = 'tyras-tutoring' and p.slug = 'bgcse-biology-mastery-programme-2027'
  and not exists (select 1 from public.program_terms t where t.program_id = p.id and t.start_date = date '2027-01-22');
```

```sql
-- step 3: check (expect one row: 2027-01-22, 2027-04-30, 0, 160000, true, opens 2026-12-14 05:00 UTC, closes 2027-01-19 04:59:59 UTC)
select t.start_date, t.end_date, t.weekly_fee_cents, t.term_fee_cents, t.active, t.registration_opens_at, t.registration_closes_at
from public.program_terms t join public.programs p on p.id = t.program_id join public.organizations o on o.id = p.organization_id
where o.slug = 'tyras-tutoring' and p.slug = 'bgcse-biology-mastery-programme-2027';
```

## Step 4: the class card at $400 a month, with the register link

```sql
-- step 4: change
update public.offerings f
set price_cents = 40000,
    price_unit = 'per_month',
    action_url = '/education/tyras-tutoring/register?program=bgcse-biology-mastery-programme-2027',
    updated_at = now()
from public.organizations o
where o.id = f.organization_id and o.slug = 'tyras-tutoring' and f.slug = 'bgcse-biology-mastery-programme-2027';
```

```sql
-- step 4: check (expect one row: 40000, per_month, the register link, true)
select f.price_cents, f.price_unit, f.action_url, f.is_published
from public.offerings f join public.organizations o on o.id = f.organization_id
where o.slug = 'tyras-tutoring' and f.slug = 'bgcse-biology-mastery-programme-2027';
```

## Step 5a: brand colour (Bex's decision, 28 Dec: the purple set, brand #62078A)

The page takes its colours from `brand_color` through `lib/businessTheme.ts`, which keeps text contrast at AA. White on #62078A is well above that. The other four colours of her set (#3D0B5C, #F7A3A0, #B03A48, #FAF4EE, in the decision note in HQ's client folder) have no field on the page; only the brand colour is used.

```sql
-- step 5a: change
update public.organizations set brand_color = '#62078A' where slug = 'tyras-tutoring';
```

```sql
-- step 5a: check (expect: #62078A)
select brand_color from public.organizations where slug = 'tyras-tutoring';
```

## Step 5b: logo (Bex's decision: option 2, butterfly rising from a book)

The file is `tyra-logo-option-2-butterfly-book.png` (1254 px square, white background) in HQ's client folder, `04_Clients\Tyra's Tutoring\brand\logo-chosen\`. **It never goes into the repo.** Upload it in the app, not with SQL:

1. Sign in as Bex (or as an owner or admin of Tyra's business). Open the business's setup page (`/business/setup`, the same page used to draft her) and its **Logo** step, then choose the file. Uploading needs the org admin role (`app/api/business/orgs/[id]/images`).
2. PortPass re-makes every uploaded logo on the server (`lib/imageProcess.ts`): a PNG no longer than 512 px, saved to the business's own folder in storage. The 1.2 MB original is under the 4 MB limit, so **no smaller copy is needed**.
3. **No transparent version is needed.** Every place the logo shows puts it on a white tile: the page's identity block (84 px), the business cards (32 to 72 px) and the register form's header. Her white background blends into that tile. A transparent PNG would look the same. A vector or transparent file is only worth asking for if she later wants the logo on her purple.

```sql
-- step 5b: check after the upload (expect: true). On the dry run this is false: the file stays out of the repo, so the dry run has no logo.
select logo_url is not null as has_logo from public.organizations where slug = 'tyras-tutoring';
```

Tyra hasn't seen or confirmed the logo or colours yet (decision note). Bex should show her before publishing.

## Step 5: before Bex publishes

Settle the open items in "Before publishing" below, and check the page in Bex's preview (My business → Preview).

## Step 6: publish (Bex only)

Bex publishes from Admin (or My business) once she's happy. For the record, publishing sets the business live and published. The dry run does the same on its own throwaway stack, and only there:

```sql
-- step 6: Bex (dry run only; on live, Bex publishes from Admin)
update public.organizations set is_published = true, status = 'live' where slug = 'tyras-tutoring';
```

```sql
-- step 6: check (expect: true, live)
select is_published, status from public.organizations where slug = 'tyras-tutoring';
```

Then open `/education/tyras-tutoring` on a phone. The class card should read "$400 a month · 4 months ($1,600)" with a Register button. The form should show the term fee and no weekly plan.

## Before publishing: what's wrong, empty or would embarrass us today

From the live draft (read-only, 28 Dec) and the dry run's screenshots.

**Must settle first**
1. **Pickup and health questions on an online class.** The form asks every parent for "Authorized pickup person(s) \*", plus an emergency contact, allergies, medications and photo consent. A pickup person makes no sense for an online class. It's a small code change (no pickup question when a class's location is Online), not done here, and needs its own PR.
2. **Students' ages.** Tyra hasn't given them. Step 2 uses 13 to 19 as a placeholder. The form refuses a date of birth outside the range, so a wrong range turns students away.
3. **No grade or exam year.** The form asks for date of birth, not school year or BGCSE sitting. For an exam class, Tyra will likely want "School" and "Year / sitting BGCSE in". The form has no such field today; "Additional notes" is the only place a parent could write it. Adding a per-class question is a code change.
4. **How to pay.** `payment_methods` is empty on her page, so the form asks no payment question. Her text says "paid directly to Tyra by wire transfer", and the class card names the bank. Set her methods to bank transfer (no card payments; Phase 2) and decide whether her page should name the bank.
5. **WhatsApp.** A WhatsApp number is already saved on her business; no phone or email is. Confirm it's Tyra's own number and that she wants it shown, before it appears as a button.

**Should fix**

6. **Good Friday**, 26 March 2027, is a class Friday (see step 3).
7. **"B$" in her text** ("B$400/month", "B$1,600"). Our style is "$400 a month" with no "B$". This is her own copy, so it's her call; the card's price line already uses our style.
8. **"Access to our digital Biology Learning Hub"** is in the class's list of what's included. Confirm it exists before we publish a promise.
9. **Registration dates in her text** say registration runs from 14 December. If she publishes in January, that reads as old news. The closing date (18 January) still stands.
10. **No photo and no FAQs.** The logo and colour are decided (steps 5a and 5b), but Tyra hasn't confirmed them yet. Without a photo the page reads as finished, but plain.

**Fine as it is**

The 80% claim is not on the page. No success rate, phone number or WhatsApp number has been made up. The location reads "Online". Prices match: $400 a month, 4 months, $1,600.

## Can #344 go to Security & QA as it stands?

Yes. It's up to date with main 6477746, its checks passed on ca676d7, and its migration is the widen-only 0029, which matches the live check exactly plus `per_month`. Security should know that 0029 must be applied on live before #344 merges, because the setup wizard and offerings API will offer "Per month". The dry run on this branch is extra evidence that the page and form show the plan correctly.

## Tyra's owner login (read from code, 28 Dec; nothing made)

**How it works.** Bex makes a claim link in Admin → Businesses → Tyra's Tutoring ("Send claim link", `app/api/admin/businesses/[id]/claim-link`). Making the link sends nothing. Bex copies it and sends it to Tyra by WhatsApp herself. Tyra opens it and either types her email and gets a sign-in code, or presses "I already have a PortPass account" and signs in at /login, which offers an email code or Google. She then presses the claim button once more, and it becomes her business.

**Can org 13 be claimed as it is?** Yes. A business is NOT_CLAIMABLE only when PortPass didn't build it (`created_by_admin` false) or when it is suspended (`db/adminBusinessActions.ts`). Being a draft doesn't block a claim. It is ALREADY_CLAIMED once `claimed_at` is set or it has an owner. Live on 28 Dec, org 13 was built by PortPass, in draft, not claimed, with 0 owners, 0 members and 0 claim links. Nothing needs changing first.

**How long the link lasts.** 30 days (`CLAIM_LINK_DAYS`). It works once. A new link cancels any earlier unused one, so if she loses it, Bex just makes another.

**What claiming gives her.** She becomes the business's owner (`org_owner`), and the medical permission comes with that role. That means she can see health details for her own students only, behind the team permission (rule 3).

**What she sees at /business/tyras-tutoring right after claiming.** The claim takes her straight there.
- At the top: "Draft" and "Not submitted yet. Finish the setup and send it for review."
- The owner's dashboard of money and attendance, empty for now.
- Cards: Finish setup, Settings, Team, Your plan, Growth report, Bookings, Registrations, Class updates, Attendance, Payments and Preview page.
- No "Public page" card until her page is published.
- Under the cards, the list of what her page is still missing.

If Bex has already published (step 8 below), the top reads "Live: Your page is public and taking bookings." and the Public page card appears.

**Order matters.** Her login can come before or after publishing. Claiming doesn't publish anything, and publishing doesn't need an owner.

## Publishing with sign-up closed until the ages arrive

**The field:** `program_terms.registration_opens_at` on her term. If it is in the future, the term is not open (`isTermOpen`, `lib/futprepTerms.ts`).

Step 3 as written sets it to 14 December 2026, which has already passed, so sign-up would open the moment she's published. To publish with sign-up closed, step 3 should use a far date instead, such as `'2027-12-31 00:00-05'`. When the ages arrive, run step 3b (below).

**What the page does while it's closed.** Read from code; the dry run ran with sign-up open.
- **Class shown:** yes. The class card shows her own price ("$400 a month" from step 4), her text and her list. The term dates don't appear, because the card takes those only from an open term.
- **No badge:** there's no "January to April 2027 · registration open" line.
- **No floating button:** there's no "Register for a class or camp" bar. The bottom button reads "See prices & get started" and goes to her prices.
- **The class card's own Register button stays,** because the offering has an `action_url`. It leads to the form, which says: "Nothing is open for registration right now. Message Tyra's Tutoring and Success Center and they'll tell you when the next one opens."
- **No date shown:** nothing on her page shows the opening date today. Futprep has that line on its own register page only.

**Hiding the button instead.** Clearing the offering's `action_url` doesn't hide it. A priced class with no link of its own gets "Request to book", which takes booking requests: a different flow, with no child or health questions.

**The cleanest options:**
- (a) **No code.** Publish with the far date and the Register button as it is. A parent who presses it is told nothing is open yet and is pointed to message Tyra.
- (b) **A small PR (my recommendation if Bex wants a date shown).** When a class's only term opens in the future, the card shows "Registration opens [date]" in place of the Register button, and the register page says the same. That needs a real opening date; a placeholder far date would show a wrong one.

```sql
-- step 3b: change (only when the ages arrive; not part of the dry run)
-- update public.programs set age_min = <min>, age_max = <max> where slug = 'bgcse-biology-mastery-programme-2027';
-- update public.program_terms set registration_opens_at = now()
--  where program_id = (select id from public.programs where slug = 'bgcse-biology-mastery-programme-2027') and name = 'January to April 2027';
```

## Live steps, in order, for Bex's yes on each

Nothing below has been done. Each step is a separate yes.

| # | Step | Who does it | What it changes on live | Who can see it |
|---|---|---|---|---|
| 1 | Apply migration 0029 | Bex / Antonio, Supabase | Lets an offering's price unit be "per month". Widens one check; no data changes | Nobody |
| 2 | Merge #344 (after Security's CLEAR) | HQ with Bex's yes | Code that shows "$400 a month · 4 months" and takes the price from the term | Every page with classes; Futprep unchanged (its checks ran) |
| 3 | Insert the class (step 2 SQL) | Bex | One new row in `programs` for org 13 | Nobody while org 13 is a draft |
| 4 | Insert the term (step 3 SQL; opening date per the section above) | Bex | One new row in `program_terms`: dates, $1,600 term fee, registration window | Nobody while it's a draft |
| 5 | Update her class card (step 4 SQL) | Bex | Offering 123 goes from $1,600 per term to $400 per month, with the register link | Nobody while it's a draft |
| 6 | Brand colour #62078A (step 5a SQL) | Bex | `organizations.brand_color` | Nobody while it's a draft |
| 7 | Logo (step 5b, in the app) | Bex or Tyra | `organizations.logo_url`, plus one file in storage | Nobody while it's a draft |
| 8 | Payment methods: bank transfer (issue 4) | Tyra in Settings, or Bex | `organizations.payment_methods` | Nobody while it's a draft |
| 9 | Make Tyra's claim link | Bex, Admin → Businesses | One `claim_links` row, valid 30 days. Sends nothing | Only whoever has the link |
| 10 | Send the link to Tyra by WhatsApp | Bex, by hand | Nothing in PortPass | Tyra |
| 11 | Tyra claims | Tyra | `claimed_at` set; she becomes `org_owner` | Tyra sees her dashboard |
| 12 | Publish | Bex, Admin | `status` live, `is_published` and `is_directory_listed` true | Everyone: her page, Education & Tutoring, search, sitemap |
| 13 | Open sign-up (step 3b) when the ages arrive | Bex | Ages on the class; `registration_opens_at` set to now | Parents can register |

Steps 3 to 8 can go in any order after step 1, but step 5 needs step 1 first. Steps 9 to 11 can come before or after step 12. Alex's CEO login has nothing to do with these steps and is not created here.

## Dry run record

- **Run:** GitHub workflow "Tyra go-live dry run (TEST data)", run 52330588253, head 5e33283, **passed**. It ran on a throwaway local Supabase, never the live one.
- **What it ran:** it seeded a copy of her draft, ran every SQL block in this runbook in order (each check passed), built the site and registered one TEST student (`@test.portpass.local`, 242-555-0140) through to Done.
- **The earlier run:** run 52329493758 failed at the health step. That was a real form bug: React reused the Continue button as Submit. It is fixed on this branch with `key`s on the two buttons, with a test.
- **The screenshots** (artifact `tyra-dry-run`, 375 and 1440): 1-page, 2-form-class, 3-form-you, 4-form-student, 5-form-health, 6-form-consent, 7-done. The Tandem evidence drive (D:) wasn't mounted, so they live in the run's artifact.
- **What the shots show:** her page in purple, with "January to April 2027 · registration open · starts Fri 22 Jan". The class card reads "$400 a month · 4 months ($1,600)" with its Register button. The form shows the class with "Ages 13–19" and "10 of 10 spots remaining", the plan line and a $1,600 total. Done says "TEST is on the list", with the reference, $1,600 and "Payment pending".
- **Two new items for "Should fix":** the form's heading says "Register your child." for students aged 13 to 19. And the Done screen says "will tell you how to pay", because no payment methods are set (issue 4).
