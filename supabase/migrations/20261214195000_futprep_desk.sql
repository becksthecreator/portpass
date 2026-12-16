create table public.futprep_desk (
 id bigint generated always as identity primary key,
 actor uuid not null,
 created_at timestamptz not null default now(),
 area text not null,
 programme text not null,
 owner_name text not null,
 due date not null,
 note text not null check (char_length(note) between 1 and 400),
 closed_at timestamptz,
 closed_by uuid,
 resolution text check (char_length(resolution) between 1 and 250)
);
alter table public.futprep_desk enable row level security;
revoke all on public.futprep_desk from public, anon, authenticated;
grant select, insert, update on public.futprep_desk to service_role;
create index futprep_desk_open on public.futprep_desk(due) where closed_at is null;
