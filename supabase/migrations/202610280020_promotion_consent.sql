-- Offers and news from PortPass: who said yes, by which channel, when,
-- under which wording, and where (Bex, 4 Dec 2026).
--
-- promotion_contacts is one row per person (an email, an account, or both)
-- with the current choice for each channel. Existing contacts have no row,
-- which is a no. promotion_consent_events keeps every change, so a "yes"
-- can always be shown with its date, wording version and source. Only the
-- adult who filled in a form is ever a contact; never a child record.
--
-- Service role only: the browser roles can't read or write either table.
-- There is no sending tool: this stores consent and an unsubscribe token.

create table if not exists public.promotion_contacts (
  id bigint generated always as identity primary key,
  email extensions.citext unique,
  phone_e164 text,
  user_id uuid unique references auth.users (id) on delete set null,
  email_opt_in boolean not null default false,
  email_changed_at timestamptz,
  text_opt_in boolean not null default false,
  text_changed_at timestamptz,
  -- 64 hex characters, from two random UUIDs: the one-click unsubscribe link.
  unsubscribe_token text not null unique default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  created_at timestamptz not null default now(),
  constraint promotion_contacts_someone check (email is not null or user_id is not null),
  constraint promotion_contacts_email_shape check (email is null or email::text = lower(btrim(email::text))),
  constraint promotion_contacts_text_needs_phone check (not text_opt_in or phone_e164 is not null)
);

create table if not exists public.promotion_consent_events (
  id bigint generated always as identity primary key,
  contact_id bigint not null references public.promotion_contacts (id) on delete cascade,
  channel text not null check (channel in ('email', 'text')),
  granted boolean not null,
  wording_version integer not null check (wording_version > 0),
  source text not null check (source in ('signup', 'registration', 'booking', 'account', 'unsubscribe')),
  created_at timestamptz not null default now()
);

create index if not exists promotion_consent_events_contact_idx on public.promotion_consent_events (contact_id, created_at desc);
create index if not exists promotion_contacts_email_opt_in_idx on public.promotion_contacts (email_changed_at) where email_opt_in;

alter table public.promotion_contacts enable row level security;
alter table public.promotion_consent_events enable row level security;
revoke all on public.promotion_contacts from anon, authenticated;
revoke all on public.promotion_consent_events from anon, authenticated;
-- Said out loud as well: no browser role reads or writes either table.
create policy promotion_contacts_browser_roles_denied on public.promotion_contacts as restrictive for all to anon, authenticated using (false) with check (false);
create policy promotion_consent_events_browser_roles_denied on public.promotion_consent_events as restrictive for all to anon, authenticated using (false) with check (false);
