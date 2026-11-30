-- The price list Bex approved on 30 Nov 2026 replaces Solo, Growing,
-- Business and Marketplace:
--   Free    B$0,   1 person, up to 50 booking requests a month, and ONE
--                  class of up to 10 places (decided 30 Nov)
--   Studio  B$79 a month, up to 5 staff
--   Club    B$149 a month, up to 15 staff, classes and terms
--   Annual: 2 months free (10 months charged for a year).
--
-- All three go in HIDDEN (is_public = false) until Bex says to show them;
-- /pricing lists no plans today anyway (19 Nov). The old four are switched
-- off and hidden, not deleted: applications.plan_code references this
-- table, and invoices and billing accounts keep the name they were made
-- under. On the day this was written no billing account and no
-- application used any of them. Wedding Desk (Bahamas Weddings By The Sea
-- only) is unchanged.
--
-- The limits (people, requests a month, the Free plan's one class of 10,
-- staff counts) are words on the plan, not yet checked by the site.
--
-- Safe to run twice: inserts skip a code that exists, and the updates set
-- the same values again.

insert into public.pricing_plans (code, name, kind, monthly_cents, annual_months_charged, commission_bps, blurb, features, badge, is_public, sort, active)
values
  ('free',   'Free',   'subscription', 0,     10, 0, 'One person, up to 50 booking requests a month.',
   '["1 person", "Up to 50 booking requests a month", "One class of up to 10 places", "Booking page", "Payment requests", "Dashboard"]'::jsonb,
   null, false, 1, true),
  ('studio', 'Studio', 'subscription', 7900,  10, 0, 'Up to 5 staff.',
   '["Up to 5 staff", "Booking page", "Client records", "Payment requests", "Dashboard", "Staff roles"]'::jsonb,
   null, false, 2, true),
  ('club',   'Club',   'subscription', 14900, 10, 0, 'Up to 15 staff, with classes and terms.',
   '["Up to 15 staff", "Classes and terms", "Registrations with places and a waitlist", "Attendance", "Booking page", "Client records", "Payment requests", "Dashboard", "Staff roles"]'::jsonb,
   null, false, 3, true)
on conflict (code) do nothing;

update public.pricing_plans
   set active = false, is_public = false, badge = null, sort = sort + 10, updated_at = now()
 where code in ('solo', 'growing', 'business', 'marketplace')
   and (active or is_public);
