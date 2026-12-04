-- Sections for every kind of business (Nov 2026), as Bex agreed on 30 Nov:
--   Education & Tutoring (new section, added HIDDEN)
--     -> Tutoring          (a tutor's one-to-one sessions and their classes)
--     -> Performing Arts   (a school that runs classes by the term)
--   Services -> Cleaning & Pressure Washing
--
-- Education & Tutoring goes in hidden: the live site shows only the
-- sections a founder has pressed "Show" on in Admin -> Sections. A
-- business can still be filed under it, and its own page and register page
-- work while it is hidden, as they do for every hidden section today.
-- lib/sections.ts mirrors only the visible rows (db/categories.integration
-- .test.ts), so it gains Education & Tutoring in the PR that shows it.
--
-- Templates set the offering type (app/api/business/orgs/[id]/offerings):
-- tutoring and cleaning are booked services; performing arts runs classes
-- by the term. A tutor's class (places, a term, a fee) is made under My
-- business -> Registrations whatever the template.
--
-- Slugs are unique across the whole table; "on conflict do nothing" keeps
-- this safe to run where a founder already added one of them by hand.

insert into public.categories (slug, name, parent_id, template, sort_order, is_visible)
select 'education', 'Education & Tutoring', null, 'program', coalesce(max(sort_order), 0) + 1, false
from public.categories
where parent_id is null
on conflict (slug) do nothing;

insert into public.categories (slug, name, parent_id, template, sort_order)
select v.slug, v.name, p.id, v.template, v.sort_order
from (values
  ('tutoring',                  'Tutoring',                    'education', 'service', 1),
  ('performing-arts',           'Performing Arts',             'education', 'program', 2),
  ('cleaning-pressure-washing', 'Cleaning & Pressure Washing', 'services',  'service', 3)
) as v(slug, name, parent_slug, template, sort_order)
join public.categories p on p.slug = v.parent_slug and p.parent_id is null
on conflict (slug) do nothing;
