-- Sections for every kind of business (Nov 2026): three new subsections so
-- a tutor, a pressure-washing company and a performing arts school each
-- have the right home once a founder shows the section in Admin -> Sections.
--   Services      -> Tutoring, Cleaning & Pressure Washing
--   Entertainment -> Performing Arts
--
-- Rows only. This does not change whether any section is shown: Services
-- and Entertainment stay hidden on the live site until a founder presses
-- "Show" on them in Admin -> Sections. A new subsection is visible by
-- default, so it appears the moment its section does.
--
-- Templates set the offering type (app/api/business/orgs/[id]/offerings):
-- tutoring and cleaning are booked services; a performing arts school runs
-- classes by the term, like a sports programme.
--
-- Slugs are unique across the whole table; "on conflict do nothing" keeps
-- this safe to run where a founder already added one of them by hand.
-- lib/sections.ts mirrors the result; db/categories.integration.test.ts
-- fails CI if the two drift apart.
insert into public.categories (slug, name, parent_id, template, sort_order)
select v.slug, v.name, p.id, v.template, v.sort_order
from (values
  ('tutoring',                  'Tutoring',                    'services',      'service', 3),
  ('cleaning-pressure-washing', 'Cleaning & Pressure Washing', 'services',      'service', 4),
  ('performing-arts',           'Performing Arts',             'entertainment', 'program', 6)
) as v(slug, name, parent_slug, template, sort_order)
join public.categories p on p.slug = v.parent_slug and p.parent_id is null
on conflict (slug) do nothing;
