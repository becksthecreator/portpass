-- Staff invite links (10 Dec 2026, Bex via HQ: "they can come on the site
-- once they get a link and make their coaches profile"). Design read and
-- approved by Security & QA with two changes, both here:
--   D1: the token travels after "#" in the link and in a POST body, never in
--       a path; only its sha256 is stored.
--   D2: the login made from an invite is switched off until an admin
--       approves it, in the same step that makes the coach's profile public.
--
-- A CEO or admin login makes an invite for one named person, as a coach or
-- a helper (never admin or CEO). The link works once, for 48 hours, and can
-- be revoked; at most 10 are open per business. The person chooses an
-- account name and a PIN and writes their profile (no photo: an admin adds
-- it, as today). Their login has no medical view and isn't the owner.
-- Nothing is sent to anyone: the link is copied and passed on by hand.

create table if not exists public.staff_invites (
  id bigint generated always as identity primary key,
  organization_id bigint not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  role text not null default 'coach' check (role in ('coach', 'helper')),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_by_staff_id bigint references public.staff_members(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  used_at timestamptz,
  used_staff_member_id bigint references public.staff_members(id) on delete set null,
  used_coach_profile_id bigint references public.coach_profiles(id) on delete set null,
  approved_at timestamptz,
  rejected_at timestamptz,
  decided_by text check (decided_by is null or char_length(decided_by) <= 160),
  constraint staff_invites_expiry check (expires_at > created_at and expires_at <= created_at + interval '7 days'),
  constraint staff_invites_one_decision check (approved_at is null or rejected_at is null),
  constraint staff_invites_decided_after_use check ((approved_at is null and rejected_at is null) or used_at is not null)
);

create index if not exists staff_invites_org_open_idx on public.staff_invites (organization_id, expires_at) where used_at is null and revoked_at is null;
create index if not exists staff_invites_org_pending_idx on public.staff_invites (organization_id, used_at) where used_at is not null and approved_at is null and rejected_at is null;

alter table public.staff_invites enable row level security;
revoke all on public.staff_invites from anon, authenticated;
drop policy if exists staff_invites_browser_roles_denied on public.staff_invites;
create policy staff_invites_browser_roles_denied on public.staff_invites as restrictive for all to anon, authenticated using (false) with check (false);

-- Make an invite: at most 10 open per business, counted under a lock so two
-- at once can't pass the cap.
create or replace function public.create_staff_invite(
  p_organization_id bigint, p_name text, p_role text, p_token_hash text, p_created_by_staff_id bigint, p_hours integer
) returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_open integer;
  v_id bigint;
begin
  if p_hours is null or p_hours < 1 or p_hours > 168 then raise exception 'INVALID_EXPIRY'; end if;
  perform pg_advisory_xact_lock(hashtextextended('staff_invites:' || p_organization_id::text, 0));
  select count(*) into v_open from public.staff_invites
   where organization_id = p_organization_id and used_at is null and revoked_at is null and expires_at > now();
  if v_open >= 10 then raise exception 'TOO_MANY_INVITES'; end if;
  insert into public.staff_invites (organization_id, name, role, token_hash, created_by_staff_id, expires_at)
  values (p_organization_id, btrim(p_name), p_role, p_token_hash, p_created_by_staff_id, now() + make_interval(hours => p_hours))
  returning id into v_id;
  return v_id;
end;
$$;

-- Use an invite, all or nothing: the token is checked and spent first (so an
-- account name is only ever checked for someone holding a valid link), then
-- the switched-off login and the hidden profile are made. Any failure rolls
-- the whole thing back and the link stays unused.
create or replace function public.use_staff_invite(
  p_token_hash text, p_account_key text, p_pin_hash text, p_display_name text, p_position_title text, p_bio text, p_slug text
) returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_invite public.staff_invites%rowtype;
  v_staff_id bigint;
  v_coach_id bigint;
begin
  select * into v_invite from public.staff_invites
   where token_hash = p_token_hash and used_at is null and revoked_at is null and expires_at > now()
   for update;
  if not found then raise exception 'INVITE_INVALID'; end if;
  if exists (select 1 from public.staff_members where account_key = p_account_key) then raise exception 'ACCOUNT_KEY_TAKEN'; end if;
  if exists (select 1 from public.staff_members where organization_id = v_invite.organization_id and name = v_invite.name and role = v_invite.role) then
    raise exception 'NAME_TAKEN';
  end if;

  insert into public.staff_members (organization_id, name, role, account_key, pin_hash, pin_changed_at, responsibilities, active, can_view_medical, is_owner)
  values (v_invite.organization_id, v_invite.name, v_invite.role, p_account_key, p_pin_hash, now(), '', false, false, false)
  returning id into v_staff_id;

  insert into public.coach_profiles (organization_id, slug, display_name, position_title, member_type, bio, public_visible, bookable, active, sort_order, staff_member_id)
  values (v_invite.organization_id, p_slug, btrim(p_display_name), btrim(p_position_title), 'coach', btrim(p_bio), false, false, true, 100, v_staff_id)
  returning id into v_coach_id;

  update public.staff_invites
     set used_at = now(), used_staff_member_id = v_staff_id, used_coach_profile_id = v_coach_id
   where id = v_invite.id;

  insert into public.audit_log (actor_user_id, organization_id, action, target_table, target_id, before, after)
  values (null, v_invite.organization_id, 'futprep.staff_invite_used', 'staff_invites', v_invite.id::text, null,
          jsonb_build_object('staff_member_id', v_staff_id, 'coach_profile_id', v_coach_id, 'role', v_invite.role));
  return v_staff_id;
end;
$$;

-- Approve or reject a used invite. Approve switches the login on and makes
-- the profile public in one step (D2); reject leaves the login off and the
-- profile hidden. Only an invite still waiting can be decided.
create or replace function public.decide_staff_invite(p_organization_id bigint, p_invite_id bigint, p_approve boolean, p_decided_by text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_invite public.staff_invites%rowtype;
begin
  select * into v_invite from public.staff_invites
   where id = p_invite_id and organization_id = p_organization_id and used_at is not null and approved_at is null and rejected_at is null
   for update;
  if not found then return false; end if;
  if p_approve then
    update public.staff_members set active = true where id = v_invite.used_staff_member_id and organization_id = p_organization_id;
    update public.coach_profiles set public_visible = true, updated_at = now() where id = v_invite.used_coach_profile_id and organization_id = p_organization_id;
    update public.staff_invites set approved_at = now(), decided_by = left(p_decided_by, 160) where id = v_invite.id;
  else
    update public.staff_members set active = false where id = v_invite.used_staff_member_id and organization_id = p_organization_id;
    update public.coach_profiles set public_visible = false, updated_at = now() where id = v_invite.used_coach_profile_id and organization_id = p_organization_id;
    update public.staff_invites set rejected_at = now(), decided_by = left(p_decided_by, 160) where id = v_invite.id;
  end if;
  insert into public.audit_log (actor_user_id, organization_id, action, target_table, target_id, before, after)
  values (null, p_organization_id, case when p_approve then 'futprep.staff_invite_approved' else 'futprep.staff_invite_rejected' end,
          'staff_invites', v_invite.id::text, null, jsonb_build_object('staff_member_id', v_invite.used_staff_member_id, 'by', left(p_decided_by, 160)));
  return true;
end;
$$;

-- Invites are deleted 30 days after they expire unused, are revoked, or are
-- decided. One that was used and is still waiting for a decision stays.
create or replace function public.purge_old_staff_invites()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  delete from public.staff_invites
   where (used_at is null and expires_at < now() - interval '30 days')
      or (revoked_at is not null and revoked_at < now() - interval '30 days')
      or (approved_at is not null and approved_at < now() - interval '30 days')
      or (rejected_at is not null and rejected_at < now() - interval '30 days');
  get diagnostics v_count = row_count;
  insert into public.audit_log (actor_user_id, organization_id, action, target_table, target_id, before, after)
  values (null, null, 'staff_invites.purged', 'staff_invites', null, null,
          jsonb_build_object('deleted', v_count, 'rule', 'staff invites removed 30 days after they expire, are revoked or are decided', 'job', 'purge-old-staff-invites'));
  return v_count;
end;
$$;

revoke all on function public.create_staff_invite(bigint, text, text, text, bigint, integer) from public, anon, authenticated;
revoke all on function public.use_staff_invite(text, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.decide_staff_invite(bigint, bigint, boolean, text) from public, anon, authenticated;
revoke all on function public.purge_old_staff_invites() from public, anon, authenticated;
grant execute on function public.create_staff_invite(bigint, text, text, text, bigint, integer) to service_role;
grant execute on function public.use_staff_invite(text, text, text, text, text, text, text) to service_role;
grant execute on function public.decide_staff_invite(bigint, bigint, boolean, text) to service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'purge-old-staff-invites';
    perform cron.schedule('purge-old-staff-invites', '25 8 * * *', 'select public.purge_old_staff_invites()');
  else
    raise notice 'pg_cron is not installed here: purge_old_staff_invites() is not scheduled.';
  end if;
end $$;
