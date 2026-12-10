-- A waitlist for a programme that isn't open yet (10 Dec 2026, Bex via HQ):
-- Futprep Juniors waits on Lyford Cay's approval and the Fundamentals on a
-- venue, so their cards on Futprep's page say "Join the waitlist" and show
-- no price or time as final.
--
-- programs.coming_soon: the programme gets a waitlist card on the business's
-- page while it is not public. It never makes a programme registrable: the
-- register form still lists only is_public programmes with an open term.
--
-- programme_interest: one row per parent who asks to hear. It holds a name,
-- an email or a phone, and which programme. No child's details. The server
-- writes it (app/api/programme-interest) and the business's staff read it.
-- No browser role can read or write it. Rows are deleted 180 days after
-- they are made, nightly (purge_expired_programme_interest, logged to
-- audit_log with a count only).
--
-- Nothing is sent to the parent: the business contacts them when the
-- programme opens.

alter table public.programs
  add column if not exists coming_soon boolean not null default false;

comment on column public.programs.coming_soon is
  'Shown on the business page as a waitlist card while not public. Never registrable by itself.';

create table if not exists public.programme_interest (
  id bigint generated always as identity primary key,
  organization_id bigint not null references public.organizations(id) on delete cascade,
  program_id bigint not null references public.programs(id) on delete cascade,
  parent_name text not null check (char_length(btrim(parent_name)) between 1 and 120),
  parent_email text check (parent_email is null or char_length(parent_email) <= 254),
  parent_phone text check (parent_phone is null or char_length(parent_phone) <= 40),
  created_at timestamptz not null default now(),
  constraint programme_interest_has_contact check (parent_email is not null or parent_phone is not null)
);

create index if not exists programme_interest_program_idx on public.programme_interest (program_id, created_at desc);
create index if not exists programme_interest_org_idx on public.programme_interest (organization_id, created_at desc);

alter table public.programme_interest enable row level security;
revoke all on public.programme_interest from anon, authenticated;
drop policy if exists programme_interest_browser_roles_denied on public.programme_interest;
create policy programme_interest_browser_roles_denied on public.programme_interest as restrictive for all to anon, authenticated using (false) with check (false);

create or replace function public.purge_expired_programme_interest()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  delete from public.programme_interest where created_at < now() - interval '180 days';
  get diagnostics v_count = row_count;
  insert into public.audit_log (actor_user_id, organization_id, action, target_table, target_id, before, after)
  values (
    null, null, 'programme_interest.purged', 'programme_interest', null, null,
    jsonb_build_object('deleted', v_count, 'rule', 'waitlist entries removed 180 days after they were made', 'job', 'purge-expired-programme-interest')
  );
  return v_count;
end;
$$;

revoke all on function public.purge_expired_programme_interest() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'purge-expired-programme-interest';
    perform cron.schedule(
      'purge-expired-programme-interest',
      '20 8 * * *',
      'select public.purge_expired_programme_interest()'
    );
  else
    raise notice 'pg_cron is not installed here: purge_expired_programme_interest() is not scheduled.';
  end if;
end $$;
