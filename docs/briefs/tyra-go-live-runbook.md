# Tyra's Tutoring: go-live runbook

For HQ, on Bex's yes, 28 Dec 2026 (tandem job 19). Nothing here has been applied to live. Bex publishes; nobody else does.

This takes Tyra's Tutoring and Success Center (`tyras-tutoring`, org 13 on live) from today's draft to a page whose BGCSE Biology class can be registered for. It builds on #344 (`feat/term-price-per-month`), which must be merged, or at least deployed, before step 6. That is the code that shows "$400 a month · 4 months ($1,600)". **Migration 0029 (step 1) is applied on live before #344 merges** (Security & QA, 28 Dec). Without it, the setup wizard and offerings API would offer "Per month" and the database would refuse it.

**How to run it.** Run each `sql` block below in order, one block at a time, in the Supabase SQL editor or through the Supabase connector. Every change block is followed by a check block, and the check must give the answer written under it before you go on. The change blocks find the business by its slug, never by a number, and are safe to re-run: a second run changes nothing.

**Dry run.** The workflow `.github/workflows/tyra-dry-run.yml` starts a throwaway local stack and seeds a copy of the draft as it is on live today (`scripts/screenshots/seed-tyra-dry-run.ts`). It then runs **these same blocks, read out of this file**, publishes on that stack only, and screenshots the page and the register form from start to Done at 375 and 1440. Its run is recorded at the end of this file.

What live looks like today (read-only check, 28 Dec): the org is a draft and unpublished; offering 123 (`bgcse-biology-mastery-programme-2027`) is `per_term` 160000 with no link (`action_url` empty); there is no class and no term; the price-unit check has no `per_month`.

## Done on live (28 Dec 2026, on Bex's yes in the HQ chat)

Run by HQ exactly as written at 9b67843. Engineering then re-read live (read-only) and every value matched:

| Step | Done | Check on live |
| --- | --- | --- |
| 1 | Migration 0029 applied | `per_month` allowed; constraint validated |
| (merge) | #344 merged at 3d311df (merge commit ccde9a2); Vercel production deployed | Futprep pages 200 |
| 2 | Class inserted | 0 to 99, Online, Friday 5:00 PM to 7:00 PM, capacity 10 |
| 3 | Term inserted | 22 Jan to 30 Apr 2027, 160000, opens 14 Dec 2026 (05:00 UTC) |
| 4 | Offering 123 updated | 40000 `per_month`, link `/education/tyras-tutoring/register?program=bgcse-biology-mastery-programme-2027` |
| 5a | Brand colour | `#62078A` |
| (pay) | `organizations.payment_methods` set to cash and bank transfer (Bex's decision, 28 Dec; set by HQ) | `["cash","bank_transfer"]`; still draft, unpublished, unclaimed |

**That column does not reach her registration form.** The form takes its payment choices from the business's Get paid settings (`organization_payment_settings`: the methods chosen, plus bank name, account name and last 4 digits for bank transfer). `organizations.payment_methods` is read only by the shop pages, and Tyra has no shop. Org 13 has no Get paid settings row (checked read-only, 28 Dec). So her form still shows the heading "Payment" with "You pay Tyra's Tutoring and Success Center directly. They'll send you a payment request after you register." It asks no payment question. The Done screen still says "Tyra's Tutoring and Success Center will tell you how to pay." Saving Get paid also rewrites `organizations.payment_methods` to match, so HQ's value is replaced as soon as she saves. See step 8.

**Still to do, each on its own yes:**
- 5b: the logo.
- 8: Get paid settings (issue 4), by Tyra after she claims, or by Bex on his yes.
- 9: the claim link.
- 10: Bex sends it to Tyra.
- 11: Tyra claims.
- 8a: Bex checks the page and dashboard (step 5c), any time before 12.
- 11a: Bex checks the owner is Tyra, immediately before 12.
- 12: Bex publishes.

Org 13 is still a draft: unpublished, unclaimed, 0 members, 0 claim links, no logo, no Get paid settings (payment methods set on the business row only). Do **not** run steps 1 to 5a again; each is written to do nothing if repeated, but there is no reason to.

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

The class's slug must equal the offering's slug, because that is how the page matches the class card to its term. A class's slug comes from its name, so the name says "Programme". **All ages** (Bex, 28 Dec). The ages can't be left empty: `programs.age_min` and `age_max` are required on live (checked 28 Dec), so "any age" is written **0 to 99**. With that range, the form and the server let every date of birth through (from a baby to a 99-year-old) and show no age warning. Only a date in the future is refused, as a typo guard. The form's class line says **"All ages"** in place of "Ages 0–99" (`isAnyAge`, `lib/futprepClasses.ts`, on this branch). Her page's class card shows no age line at all, because her offering has no ages of its own. Location is "Online", as her own page text says.

```sql
-- step 2: change
insert into public.programs (organization_id, slug, name, program_type, audience, is_public, age_min, age_max, coed, location, day_of_week, start_time, end_time, capacity, active)
select o.id, 'bgcse-biology-mastery-programme-2027', 'BGCSE Biology Mastery Programme 2027', 'term', 'children', true, 0, 99, true, 'Online', 'Friday', '5:00 PM', '7:00 PM', 10, true
from public.organizations o
where o.slug = 'tyras-tutoring'
  and not exists (select 1 from public.programs p where p.organization_id = o.id and p.slug = 'bgcse-biology-mastery-programme-2027');
```

```sql
-- step 2: check (expect one row: Friday, 5:00 PM, 7:00 PM, 10, Online, 0, 99, true)
select p.day_of_week, p.start_time, p.end_time, p.capacity, p.location, p.age_min, p.age_max, p.active
from public.programs p join public.organizations o on o.id = p.organization_id
where o.slug = 'tyras-tutoring' and p.slug = 'bgcse-biology-mastery-programme-2027';
```

## Step 3: the term (fee $1,600, no weekly fee, dates, registration window)

Term fee 1600 (160000 cents), weekly fee blank (0, so the form offers no weekly plan), 22 January to 30 April 2027. Registration opens and closes as her page says: 14 December 2026 to 18 January 2027, Nassau time. The open date has already passed, so **registration is open as soon as Bex publishes**. Bex has asked for that: all ages, open on publish (28 Dec). Leave this date as it is.

Good Friday, 26 March 2027, is a break: 15 Fridays, 14 classes. The live term already has it (HQ, 28 Dec); the insert below carries it so a fresh run matches.

```sql
-- step 3: change
insert into public.program_terms (program_id, name, start_date, end_date, weekly_fee_cents, term_fee_cents, registration_fee_cents, active, registration_opens_at, registration_closes_at, break_dates)
select p.id, 'January to April 2027', date '2027-01-22', date '2027-04-30', 0, 160000, 0, true,
       timestamptz '2026-12-14 00:00:00-05', timestamptz '2027-01-18 23:59:59-05', array['2027-03-26']::date[]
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

## Step 5d: her page layout, like Futprep's in her colours (Bex, 28 Dec: "make tyras layout differen similar to futpreps but with her style and her color")

Only after the PR that adds the classes layout (`feat/classes-layout`) has merged. Before that, Bex can see it on her draft without any change: `/business/tyras-tutoring/preview?layout=classes`. The layout is `app/_components/blocks/ClassesTemplate.tsx`, an editorial poster (Bex, 28 Dec: "its to basic"): a giant headline on dark purple with her logo and name small at the top, fact tiles (Fri 5–7 pm, 22 Jan → 30 Apr, 14 classes, 10 seats, $400 a month, All ages), the class, what's included as stacked tabs, how it works in three big numbers, the term as a timetable with Good Friday marked "No class", about, and a closing poster with the Register button. `theme.headline` is the hero's statement (up to 80 characters; a word between *asterisks* is set in pink): HQ suggests "BGCSE Biology *Mastery*", for Bex to confirm; without it the hero is her business name. `theme.closing` can replace "Register now." (up to 40). `organizations.theme` gives the other four colours of her set; each is used only where text on it reads at AA (`lib/classesLayout.ts`). `background` is also read by her registration form, whose dark header turns from #62078A to #3D0B5C.

```sql
-- step 5d: change
update public.organizations set identity_layout = 'classes', theme = coalesce(theme, '{}'::jsonb) || '{"background":"#3D0B5C","accent":"#F7A3A0","accentDark":"#B03A48","paper":"#FAF4EE","headline":"BGCSE Biology *Mastery*"}'::jsonb where slug = 'tyras-tutoring';
```

```sql
-- step 5d: check (expect: classes, #3D0B5C, #F7A3A0, #B03A48, #FAF4EE, BGCSE Biology *Mastery*)
select identity_layout, theme->>'background', theme->>'accent', theme->>'accentDark', theme->>'paper', theme->>'headline' from public.organizations where slug = 'tyras-tutoring';
```

To undo: `update public.organizations set identity_layout = null where slug = 'tyras-tutoring';` (the theme keys can stay; the shared template reads only `background`).

## Step 5c: Bex checks, any time before publishing (Bex, 28 Dec)

Do this any time before step 12 (publish). Bex may do it after the claim link has gone out ("I can check a dashboard when I get home", 28 Dec). Read from code; nothing here changes live.

**Getting in.** Sign in as the platform owner. Business pages accept a platform owner with no membership, but first ask for the admin second step (`/admin/verify`, then back) if it hasn't been done recently (`requireOrgRole` and `platformStepUpMissing` in `lib/auth/guards.ts`). Nothing about this needs Tyra or an owner on org 13.

**1. The draft page: `/business/tyras-tutoring/preview`.** It shows the public page template with a banner, "Preview: this is how your page will look. It isn't public yet." Not everything shows up the same here as on the published page:
- No term badge, no "4 months ($1,600)" line and no term dates on the card. The preview shows the card's own price, "$400 a month". The badge, the line and the dates come from the open term on the public page only.
- No "Register for a class or camp" bar and no "Request to book". The bottom button reads "See prices & get started".

Tick these sections, top to bottom (a section with nothing in it doesn't appear):
1. **Header:** her name in Fraunces, the logo on its white tile, the purple #62078A band, the one-liner, "Education & Tutoring · Nassau, New Providence".
2. **Proof line:** only if years in business, a rating or awards are set. Expect none.
3. **About:** her description.
4. **Photos:** none yet, so expect none.
5. **What she sells:** the BGCSE Biology card, $400 a month, her summary and list of what's included. It has a "Register BGCSE Biology Mastery Programme 2027 →" button (see 3 below).
6. **Practical facts:** "Fridays 5:00–7:00 PM" and the like, from the card.
7. **Owner:** only if an owner name or bio is set.
8. **Questions:** none yet, so expect none.
9. **Buttons:** "Book on WhatsApp" if her WhatsApp number is set (it is on live; confirm it's hers, issue 5), "Enquire" if there is no number, and "Share". **Don't press Send on the enquiry form or Book on WhatsApp:** they are real.
10. **Footer:** "Tyra's Tutoring and Success Center · Booking and payments powered by PortPass".

**2. The owner dashboard: `/business/tyras-tutoring`.** Bex sees what Tyra will see after claiming, as a platform owner:
- "Draft", with "Not submitted yet. Finish the setup and send it for review."
- The money and attendance dashboard, empty.
- Cards: Finish setup, Settings, Team, Your plan, Growth report, Bookings, Registrations, Class updates, Attendance, Payments (only if the payments permission applies to him) and Preview page.
- No Public page card.
- The "missing from your page" list. Use it as a last check against "Before publishing".

**3. The register form: he can't walk it while she is a draft.** The form page (`/education/tyras-tutoring/register`) only opens for a published business that is live or approved (`getRegistrationBusiness`, `db/registrationBusiness.ts`). On a draft it shows "Not found", and that includes the preview card's Register button.
- After publishing (step 12) he can step through the form. Nothing is saved until the last button, "Submit registration", is pressed (one `fetch` to `/api/registrations`; the steps before only count an anonymous "started" event). **He must stop before Submit:** pressing it makes a real live registration and emails, and there are to be no live test registrations.
- To see the whole form to Done without touching live, use this branch's dry run screenshots (2-form-class to 7-done, 375 and 1440). They run on a throwaway copy of her draft with these same steps.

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
2. **Ages: settled.** All ages (Bex, 28 Dec). Step 2 writes 0 to 99, which the form shows as "All ages", and no date of birth is turned away. The form still says "Register your child." and asks for a parent, so an adult learner registers themselves as their own "parent". That's fine for a BGCSE class.
3. **No grade or exam year.** The form asks for date of birth, not school year or BGCSE sitting. For an exam class, Tyra will likely want "School" and "Year / sitting BGCSE in". The form has no such field today; "Additional notes" is the only place a parent could write it. Adding a per-class question is a code change.
4. **How to pay: decided, not yet on the form.** Bex decided cash or bank transfer (28 Dec), with no card payments (Phase 2). The form reads Get paid settings, and she has none yet (step 8). Once Get paid has cash, and bank transfer with the bank name, account name and last 4 digits, the form shows "Payment method \*" with two choices, "Cash" ("Pay Tyra's Tutoring and Success Center in person.") and "Bank transfer" ("Transfer from your bank or its app."), and requires one ("Choose how you'll pay."). Choosing bank transfer shows a box with her bank details. The Done screen then says "Pay Tyra's Tutoring and Success Center in cash, in person." or "Transfer to {account name} at {bank name} (account ending {last 4})." Her own text says "paid directly to Tyra by wire transfer" and the class card names the bank. Still to decide: whether her page should name the bank.
5. **WhatsApp.** A WhatsApp number is already saved on her business; no phone or email is. Confirm it's Tyra's own number and that she wants it shown, before it appears as a button.

**Should fix**

6. **Good Friday**, 26 March 2027, is a class Friday (see step 3).
7. **"B$" in her text** ("B$400/month", "B$1,600"). Our style is "$400 a month" with no "B$". This is her own copy, so it's her call; the card's price line already uses our style.
8. **"Access to our digital Biology Learning Hub"** is in the class's list of what's included. Confirm it exists before we publish a promise.
9. **Registration dates in her text** say registration runs from 14 December. If she publishes in January, that reads as old news. The closing date (18 January) still stands.
10. **No photo and no FAQs.** The logo and colour are decided (steps 5a and 5b), but Tyra hasn't confirmed them yet. Without a photo the page reads as finished, but plain.

**Known wording gaps (for Bex; code left as is)**

11. **"Register your child."** The form's heading and its "Child full name" field assume a parent registering a child. An adult learner registers themselves as their own "parent" and "child". Bex decided to leave the code. Fixing it would mean a per-class "who's registering" setting.
12. **"will tell you how to pay"** on Done. Still open: it goes away once step 8 (Get paid settings) is done (issue 4).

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

Once Bex has published (step 12 below), the top reads "Live: Your page is public and taking bookings." and the Public page card appears.

**Order (Security & QA, 28 Dec): Tyra claims first, and Bex publishes only after checking who claimed.** Whoever holds the link becomes `org_owner`, and with that comes the medical view of her students. A platform owner can't see medical details, so Bex can't check that view himself. Step 11a below is that check.

## Sign-up opens when Bex publishes (all ages)

Bex decided on 28 Dec to run the class at all ages, so sign-up doesn't wait for anything. It opens the moment the page is published.

- **Opening date:** step 3 keeps `program_terms.registration_opens_at` at 14 December 2026, which has passed. The term is open as soon as it exists; `isTermOpen` in `lib/futprepTerms.ts` checks the term is active, unfinished and inside its window.
- **Nobody sees it before publishing:** her page and register form aren't public while the business is a draft.
- **Closing date:** sign-up closes at 23:59 on 18 January 2027, Nassau time (`registration_closes_at`). To take registrations after that, move that date. That is a later, optional step.
- **What the page shows once she is published:** the badge "January to April 2027 · registration open · starts Fri 22 Jan", the class card at "$400 a month · 4 months ($1,600)" with its Register button, and the "Register for a class or camp" bar.
- **What the form shows:** the class line reads "All ages · Fridays 5:00 PM–7:00 PM · January to April 2027".

**To close sign-up later (optional, only if Bex asks):** set `registration_opens_at` to a future date. While it's closed, the Register button leads to "Nothing is open for registration right now. Message Tyra's Tutoring and Success Center and they'll tell you when the next one opens." No opening date is shown. Showing one would need a code change, which hasn't been asked for.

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
| 7a | **Done 28 Dec (HQ, on Bex's yes, after #381 merged as cad4dfc).** Classes layout and her colours (step 5d SQL) | HQ on Bex's yes | `organizations.identity_layout` = 'classes', five keys in `organizations.theme` (four colours and the headline) | Nobody while it's a draft; Bex in her preview |
| 8 | Get paid: cash, and bank transfer with bank name, account name and last 4 (issue 4) | Tyra, in her setup's Get paid step after she claims (she has the bank details); or Bex in Admin → Payments, on his yes | One `organization_payment_settings` row; it also rewrites `organizations.payment_methods` to match | Nobody while it's a draft; then every parent on the form and the Done screen |
| 8a | Bex checks the preview and dashboard (step 5c) | Bex, signed in | Nothing | Bex only |
| 9 | Make Tyra's claim link | Bex, Admin → Businesses | One `claim_links` row, valid 30 days. Sends nothing | Only whoever has the link |
| 10 | Send the link to Tyra by WhatsApp | Bex, by hand | Nothing in PortPass | Tyra |
| 11 | Tyra claims | Tyra | `claimed_at` set; she becomes `org_owner` | Tyra sees her dashboard |
| 11a | Bex confirms the owner is Tyra | Bex: Admin → People | Nothing. Find the account with the membership "Tyra's Tutoring and Success Center · Owner" and check its email is Tyra's own. Admin → Audit should also show one `business.claimed`. If it isn't her, see "If the wrong person claims" below | Bex only |
| 12 | Publish (only after 11a) | Bex, Admin | `status` live, `is_published` and `is_directory_listed` true | Everyone: her page, Education & Tutoring, search, sitemap |
| 13 | (Optional, later) Move the closing date if she takes students after 18 Jan | Bex | `registration_closes_at` on her term | Parents can register for longer |

**The order (Bex via HQ, 28 Dec; Security & QA agreed): 9 → 10 → 11, with 8a any time before 12, and 11a immediately before 12.** Bex makes the claim link and WhatsApps it, and Tyra claims. Bex checks the preview and dashboard whenever he can. He confirms her email (11a) right before he publishes. **Whoever opens the link first becomes the owner,** so Tyra may see her dashboard before Bex has checked it. That is safe because nothing about students exists until publishing. Publishing is what opens sign-up. Why: an owner can see her students' health details and a platform owner can't, so no student data may exist until the owner is confirmed. Sign-up opens at step 12. Steps 3 to 8 can go in any order after step 1, but step 5 needs step 1 first. Tyra's owner login may come before Alex's Futprep CEO login (Bex, 28 Dec). The two are separate: hers is a PortPass account claiming org 13, and his is a Futprep staff login. His is not created here.

### If the wrong person claims (step 11a fails)

Don't publish. Nothing about students exists yet (sign-up opens only at step 12), so no health details are exposed, but that person can see and edit her draft until fixed.

The app can't undo a claim on its own today:
- **Remove** in Admin → People refuses to remove a business's only owner ("LAST_OWNER", `removeMember` in `db/adminPeople.ts`), and changing the only owner's role is refused the same way.
- A new claim link is refused once `claimed_at` is set ("ALREADY_CLAIMED", `createClaimLink` in `db/adminBusinessActions.ts`).

So the fix is a live database change, run only on Bex's yes. Org 13 should have no members and no invites before Tyra, so it removes **every** membership and every invite on org 13, not only the owner. That covers anyone the wrong claimer invited in the meantime. It then makes the business claimable again. Bex then makes a new link (step 9) and repeats 10 to 11a.

```text
-- step 11b: change (live, only if 11a failed, only on Bex's yes; not run by the dry run)
-- begin;  -- all three or none: a half-run can't leave org 13 claimed with no owner
-- delete from public.organization_members where organization_id = (select id from public.organizations where slug = 'tyras-tutoring');
-- delete from public.organization_invites where organization_id = (select id from public.organizations where slug = 'tyras-tutoring');
-- update public.organizations set claimed_at = null where slug = 'tyras-tutoring';
-- commit;
-- check (expect: 0 members, 0 invites, claimed_at null)
-- select (select count(*) from public.organization_members where organization_id = o.id) as members,
--        (select count(*) from public.organization_invites where organization_id = o.id) as invites,
--        o.claimed_at
--   from public.organizations o where o.slug = 'tyras-tutoring';
```

Then:
- Press "Force sign-out" in Admin → People for that person and for anyone they invited.
- Read Admin → Audit for org 13: everything that person changed (details, prices, offerings, team, images).
- Re-check the preview (step 5c) and put back anything they changed.

**Before Security can clear #378 (Security & QA, 28 Dec):** after #344 merges, #378 is retargeted to `main`. Its new head must pass PortPass CI, Phase 1 and Term 2 there before Security gives its CLEAR. The runs on the stacked branch don't count for this.

## Dry run record

**Latest:** run 52341017406 on 9b67843 (all ages, the order of steps fixed, 11b in a transaction) **passed**. The same head also passed Phase 1 (52341035789) and Term 2 (52341042274). The first run is recorded below.

- **Run:** GitHub workflow "Tyra go-live dry run (TEST data)", run 52330588253, head 5e33283, **passed**. It ran on a throwaway local Supabase, never the live one.
- **What it ran:** it seeded a copy of her draft, ran every SQL block in this runbook in order (each check passed), built the site and registered one TEST student (`@test.portpass.local`, 242-555-0140) through to Done.
- **The earlier run:** run 52329493758 failed at the health step. That was a real form bug: React reused the Continue button as Submit. It is fixed on this branch with `key`s on the two buttons, with a test.
- **The screenshots** (artifact `tyra-dry-run`, 375 and 1440): 1-page, 2-form-class, 3-form-you, 4-form-student, 5-form-health, 6-form-consent, 7-done. The Tandem evidence drive (D:) wasn't mounted, so they live in the run's artifact.
- **What the shots show:** her page in purple, with "January to April 2027 · registration open · starts Fri 22 Jan". The class card reads "$400 a month · 4 months ($1,600)" with its Register button. The form shows the class with "Ages 13–19" and "10 of 10 spots remaining", the plan line and a $1,600 total. Done says "TEST is on the list", with the reference, $1,600 and "Payment pending".
- **Two new items for "Should fix":** the form's heading says "Register your child." for students aged 13 to 19. And the Done screen says "will tell you how to pay", because no payment methods are set (issue 4).
