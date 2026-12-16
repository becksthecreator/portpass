-- Futprep's private-session prices, confirmed by Bex on 16 Dec 2026 for all
-- coaches: $40 for 30 minutes and $80 for 60 minutes (were $35 and $70).
--
-- Two rows change, and nothing else: live they are offerings 13
-- (private-1on1) and 37 (private-60). Each row's price and its price bullet
-- change together, so the offering pages don't show the old price.
--
-- Guarded on the current values. A row is changed only if it is still
-- Futprep's, still that slug, still $35 / $70, and still carries exactly the
-- old bullets. If anything differs (someone already changed it), that row
-- is left alone and the update is a no-op. A local stack, whose Futprep
-- organisation is made after the migrations run, has no such rows, so it
-- is a no-op there too.
--
-- Requests already sent keep the price they were made at
-- (private_session_requests.price_cents). Coach pay is separate and does
-- not change.

update public.offerings f
   set price_cents = v.new_price_cents,
       inclusions = v.new_inclusions,
       updated_at = now()
  from public.organizations o,
       (values
         ('private-1on1', 3500, array['30 minutes', '1 child', '$35 a session']::text[], 4000, array['30 minutes', '1 child', '$40 a session']::text[]),
         ('private-60',   7000, array['60 minutes', '1 child', '$70 a session']::text[], 8000, array['60 minutes', '1 child', '$80 a session']::text[])
       ) as v(slug, old_price_cents, old_inclusions, new_price_cents, new_inclusions)
 where f.organization_id = o.id
   and o.slug = 'futprep'
   and f.type = 'service'
   and f.slug = v.slug
   and f.price_cents = v.old_price_cents
   and f.inclusions = v.old_inclusions;
