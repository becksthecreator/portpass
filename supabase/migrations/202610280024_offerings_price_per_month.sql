-- A class paid by the month (10 Dec 2026, Bex's "Yes, all eight", D2):
-- Tyra's Tutoring's BGCSE class is $1,600 for the term, paid $400 a month
-- over four months. Its class offering holds the monthly price with the new
-- unit 'per_month'; the term row (program_terms) holds the term fee with no
-- weekly fee, which is what the registration form charges. The page and the
-- card read "$400 a month · 4 months ($1,600)" (lib/futprepTermPrices.ts).
--
-- Widens the check only: every existing value stays valid. Safe to re-run.

alter table public.offerings drop constraint if exists offerings_price_unit_check;
alter table public.offerings add constraint offerings_price_unit_check
  check (price_unit in ('per_session', 'per_term', 'per_month', 'per_hour', 'per_day', 'per_person', 'per_child', 'from'));
