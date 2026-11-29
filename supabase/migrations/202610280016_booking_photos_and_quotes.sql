-- Photos on a booking request, and the business's quote (29 Nov 2026, the
-- first job for the new clients). A customer asking for a job ("pressure
-- wash my driveway") can add up to 5 photos of it. The business looks at
-- them and sends back a quote, a price and a day. The customer accepts it,
-- which confirms the booking at that price, or declines it, which closes
-- the request. Nothing is charged here: money is still asked for afterwards
-- with a payment request, and paid to the business directly, by cash or
-- bank transfer.
--
-- Photos are private. They live in the request-photos bucket, which has no
-- public read and no storage.objects policy for any browser role, so only
-- the server's service role can write, read or remove one. People see them
-- only through short-lived signed links: the business's team on its
-- Bookings screen, and the customer on their own request page. Every photo
-- is re-made on the server before it is stored (lib/imageProcess.ts): a
-- JPEG of at most 2048 px, with nothing the phone wrote into the file
-- (where it was taken, when, on which device). They're removed 90 days
-- after the request is closed, and in any case 180 days after upload,
-- whatever the request's state (the daily job).
--
-- An offering for under-18s never takes photos: the form doesn't offer
-- them, and the route refuses them.

-- ---- the bucket ----------------------------------------------------------------------

-- Guarded like 202610170001: the local CI stack runs with storage off.
-- 5 MB a file, JPEG only (what the server makes from any upload).
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('request-photos', 'request-photos', false, 5242880, array['image/jpeg'])
    on conflict (id) do update
      set public = excluded.public,
          file_size_limit = excluded.file_size_limit,
          allowed_mime_types = excluded.allowed_mime_types;
  end if;
end $$;

-- ---- the photos ----------------------------------------------------------------------

create table if not exists public.booking_request_photos (
  id                  bigint generated always as identity primary key,
  booking_request_id  bigint not null references public.booking_requests(id) on delete cascade,
  organization_id     bigint not null references public.organizations(id) on delete cascade,
  -- org/<business>/requests/<request>/<32 random hex>.jpg
  storage_path        text not null unique check (storage_path ~ '^org/[0-9]+/requests/[0-9]+/[a-f0-9]{32}\.jpg$'),
  width               integer not null check (width between 1 and 4096),
  height              integer not null check (height between 1 and 4096),
  bytes               integer not null check (bytes between 1 and 5242880),
  created_at          timestamptz not null default now()
);
create index if not exists booking_request_photos_request_idx on public.booking_request_photos (booking_request_id, id);
alter table public.booking_request_photos enable row level security;
revoke all on public.booking_request_photos from anon, authenticated;
-- Like every owner-only table (202610180001): an explicit deny for the
-- browser roles, so the guarantee doesn't rest on the revoke alone.
drop policy if exists booking_request_photos_browser_roles_denied on public.booking_request_photos;
create policy booking_request_photos_browser_roles_denied on public.booking_request_photos
  as restrictive for all to anon, authenticated using (false) with check (false);

-- A photo belongs to its request's business and sits under that request's
-- own folder; a request takes photos only while it's new and not yet
-- quoted, at most 5, and never one for an offering for under-18s (the
-- adult said they were the child's guardian). The request's row is locked
-- first, so two uploads at once can't both be the fifth.
create or replace function public.booking_request_photo_guard()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_org bigint;
  v_status text;
  v_quoted timestamptz;
  v_child boolean;
  v_count integer;
begin
  select organization_id, status, quote_sent_at, guardian_confirmed into v_org, v_status, v_quoted, v_child
  from public.booking_requests
  where id = new.booking_request_id
  for no key update;
  if v_org is null then
    raise exception 'BOOKING_PHOTO_NO_REQUEST';
  end if;
  if v_org <> new.organization_id
     or new.storage_path not like 'org/' || v_org || '/requests/' || new.booking_request_id || '/%' then
    raise exception 'BOOKING_PHOTO_WRONG_REQUEST';
  end if;
  if v_child then
    raise exception 'BOOKING_PHOTO_CHILD';
  end if;
  if v_status <> 'new' or v_quoted is not null then
    raise exception 'BOOKING_PHOTO_CLOSED';
  end if;
  select count(*) into v_count from public.booking_request_photos where booking_request_id = new.booking_request_id;
  if v_count >= 5 then
    raise exception 'BOOKING_PHOTOS_FULL';
  end if;
  return new;
end;
$$;

drop trigger if exists booking_request_photo_guard on public.booking_request_photos;
create trigger booking_request_photo_guard
  before insert on public.booking_request_photos
  for each row execute function public.booking_request_photo_guard();

-- A photo is never moved to another request or rewritten: it's removed and
-- added again.
create or replace function public.booking_request_photo_frozen()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  raise exception 'BOOKING_PHOTO_FROZEN';
end;
$$;

drop trigger if exists booking_request_photo_frozen on public.booking_request_photos;
create trigger booking_request_photo_frozen
  before update on public.booking_request_photos
  for each row execute function public.booking_request_photo_frozen();

-- ---- the quote -----------------------------------------------------------------------

-- The newest quote on a request: a price, a day (and a time if the
-- business gives one) and a short note. Sending a new one replaces it
-- while the customer hasn't answered. The customer's answer is recorded
-- against the quote they saw (quote_sent_at), so a page left open on an
-- older quote can't accept a newer one.
alter table public.booking_requests
  add column if not exists quote_cents        integer check (quote_cents is null or (quote_cents >= 0 and quote_cents <= 10000000)),
  add column if not exists quote_date         date,
  add column if not exists quote_time         text check (quote_time is null or quote_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  add column if not exists quote_note         text not null default '' check (length(quote_note) <= 500),
  add column if not exists quote_sent_at      timestamptz,
  add column if not exists quote_sent_by_name text check (quote_sent_by_name is null or length(quote_sent_by_name) <= 120),
  add column if not exists quote_answer       text check (quote_answer is null or quote_answer in ('accepted', 'declined')),
  add column if not exists quote_answered_at  timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'booking_requests_quote_whole') then
    -- A quote has a price, a day and a time it was sent, or none of them.
    alter table public.booking_requests add constraint booking_requests_quote_whole check (
      (quote_cents is null and quote_date is null and quote_sent_at is null)
      or (quote_cents is not null and quote_date is not null and quote_sent_at is not null)
    );
  end if;
  if not exists (select 1 from pg_constraint where conname = 'booking_requests_quote_answer_has_quote') then
    alter table public.booking_requests add constraint booking_requests_quote_answer_has_quote check (
      (quote_answer is null and quote_answered_at is null)
      or (quote_answer is not null and quote_answered_at is not null and quote_sent_at is not null)
    );
  end if;
end $$;

-- For the daily job: photos of closed requests, oldest first.
create index if not exists booking_requests_closed_idx on public.booking_requests (updated_at)
  where status in ('done', 'declined', 'cancelled');
