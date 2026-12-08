-- Browse by industry (Adon's fixes, approved by Bex, 8 Dec 2026). The 16
-- industries (lib/industries.ts) and "Your industry isn't listed" can be
-- filed as interest, so the "Be the first" and "Tell us" forms say which
-- industry they are about. Only the list of allowed categories grows:
-- every existing row stays valid, nothing is rewritten.
-- lib/interestCategories.ts mirrors this list; change both together.
alter table public.interest_submissions drop constraint if exists interest_submissions_category_check;
alter table public.interest_submissions add constraint interest_submissions_category_check
  check (category in (
    'venues', 'events', 'entertainment', 'djs', 'sound-equipment', 'party-rentals', 'photo-booths',
    'sports-fitness', 'weddings', 'tours',
    'services', 'photography', 'phone-tech-repair',
    'shop', 'apparel-merch',
    'tourism-hospitality', 'financial-services', 'real-estate-construction', 'food-drink',
    'retail-brands', 'health-medical', 'beauty-wellness',
    'education-tutoring', 'events-weddings', 'tours-boats-water-sports', 'marine-fishing-agriculture',
    'transport-logistics', 'legal-professional', 'arts-entertainment', 'home-trade-services',
    'industry-not-listed'
  ));
