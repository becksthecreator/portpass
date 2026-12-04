-- One phone number per PortPass account, and every stored email trimmed
-- and lower-cased (Bex, 4 Dec 2026).
--
-- 1. profiles.phone_e164 is unique where set. Only accounts: families share
--    numbers, so people, registrations and booking contacts are untouched.
--    If two accounts already share a number the migration stops here with
--    a plain message and changes nothing: a founder decides which account
--    keeps it first.
-- 2. Every email column is trimmed and lower-cased on the way in, by a
--    trigger, whatever code path writes it. The app does this too; this is
--    the second belt. Live data was checked on 4 Dec: every stored email is
--    already trimmed and lower-case, so nothing is rewritten here.

do $$
declare
  shared integer;
begin
  select count(*) into shared
  from (select phone_e164 from public.profiles where phone_e164 is not null group by phone_e164 having count(*) > 1) d;
  if shared > 0 then
    raise exception 'profiles: % phone number(s) are on more than one account. Choose which account keeps each number and clear it from the others, then apply this again.', shared;
  end if;
end $$;

create unique index if not exists profiles_phone_e164_unique on public.profiles (phone_e164) where phone_e164 is not null;

create or replace function public.lowercase_email_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  col text;
  row_json jsonb := to_jsonb(new);
  patch jsonb := '{}'::jsonb;
begin
  foreach col in array tg_argv loop
    if row_json ? col and jsonb_typeof(row_json -> col) = 'string' then
      patch := patch || jsonb_build_object(col, lower(btrim(row_json ->> col)));
    end if;
  end loop;
  if patch = '{}'::jsonb then
    return new;
  end if;
  return jsonb_populate_record(new, patch);
end;
$$;

revoke all on function public.lowercase_email_columns() from public, anon, authenticated;

-- Each table that stores an email address, and its email columns. A table
-- not in this database (an older or newer schema) is skipped.
do $$
declare
  item record;
begin
  for item in
    select * from (values
      ('applications', array['email']),
      ('billing_accounts', array['billing_email']),
      ('booking_requests', array['customer_email']),
      ('drop_waitlist', array['email']),
      ('event_tickets', array['email']),
      ('interest_submissions', array['email']),
      ('leads', array['email']),
      ('message_log', array['recipient']),
      ('organization_invites', array['email']),
      ('organizations', array['email', 'public_email']),
      ('payment_requests', array['customer_email']),
      ('people', array['email']),
      ('private_session_requests', array['parent_email']),
      ('registrations', array['parent_email']),
      ('reservations', array['buyer_email']),
      ('staff_members', array['email']),
      ('wedding_leads', array['email'])
    ) as t(table_name, columns)
  loop
    if to_regclass('public.' || item.table_name) is not null then
      execute format('drop trigger if exists %I on public.%I', item.table_name || '_lowercase_email', item.table_name);
      execute format(
        'create trigger %I before insert or update on public.%I for each row execute function public.lowercase_email_columns(%s)',
        item.table_name || '_lowercase_email',
        item.table_name,
        (select string_agg(quote_literal(c), ', ') from unnest(item.columns) c)
      );
    end if;
  end loop;
end $$;
