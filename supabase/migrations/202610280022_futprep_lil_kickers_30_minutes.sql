-- Futprep Lil Kickers is Saturdays 9:00 to 9:30 AM (Bex, 10 Dec 2026).
-- The class itself (programs, which /futprep/register reads) already says
-- 9:30; the class card on Futprep's PortPass page (offerings) still said
-- 9:00-9:35 and "35-minute". Only that card's text changes. Running it
-- again changes nothing.
update public.offerings
   set schedule_text = replace(schedule_text, '9:00-9:35 AM', '9:00-9:30 AM'),
       inclusions = array_replace(inclusions, '35-minute Saturday session, 9:00', '30-minute Saturday session, 9:00'),
       updated_at = now()
 where organization_id = (select id from public.organizations where slug = 'futprep')
   and slug = 'lil-kickers'
   and (schedule_text like '%9:00-9:35 AM%' or '35-minute Saturday session, 9:00' = any(inclusions));
