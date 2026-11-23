-- 0005 — What the sync engine needs to pull changes (S4a-2).
-- Run after 0004.
--
-- Why a server time: the device sets updated_at itself (it decides "last
-- write wins"), so it can be hours old when it arrives: a report edited
-- offline at 10:00 and uploaded at 15:00 has updated_at 10:00. A device that
-- pulled at 14:00 would never see it. server_updated_at is stamped by
-- Postgres when the row really changes, so "everything after my last pull"
-- is exact.

-- ---------------------------------------------------------------------------
-- Server change time on reports and photos
-- ---------------------------------------------------------------------------
alter table public.reports
  add column server_updated_at timestamptz not null default clock_timestamp();

alter table public.photos
  add column server_updated_at timestamptz not null default clock_timestamp();

create index reports_server_updated_at_idx on public.reports (server_updated_at);
create index photos_server_updated_at_idx  on public.photos (server_updated_at);

-- clock_timestamp(), not now(): now() is the start of the transaction, the
-- same for every row it touches.
create or replace function public.stamp_server_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.server_updated_at := clock_timestamp();
  return new;
end;
$$;

-- Trigger names run in alphabetical order: "stamp…" after "guard…", so a
-- refused update is never stamped.
create trigger stamp_server_updated_at
  before insert or update on public.reports
  for each row execute function public.stamp_server_updated_at();

create trigger stamp_server_updated_at
  before insert or update on public.photos
  for each row execute function public.stamp_server_updated_at();

-- ---------------------------------------------------------------------------
-- Deletions: a deleted row cannot be pulled, so its id is written here.
-- ---------------------------------------------------------------------------
create table public.sync_deletions (
  id         bigint generated always as identity primary key,
  entity     text not null check (entity in ('report', 'photo')),
  entity_id  uuid not null,
  report_id  uuid not null,
  deleted_at timestamptz not null default clock_timestamp()
);

create index sync_deletions_deleted_at_idx on public.sync_deletions (deleted_at);

alter table public.sync_deletions enable row level security;

-- Read-only through the API, like report_events.
create policy "Allowed users can read deletions"
  on public.sync_deletions for select
  to authenticated
  using ((select public.is_allowed_user()));

create or replace function public.log_deletion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'reports' then
    insert into public.sync_deletions (entity, entity_id, report_id)
    values ('report', old.id, old.id);
  else
    insert into public.sync_deletions (entity, entity_id, report_id)
    values ('photo', old.id, old.report_id);
  end if;
  return null;
end;
$$;

create trigger log_deletion
  after delete on public.reports
  for each row execute function public.log_deletion();

create trigger log_deletion
  after delete on public.photos
  for each row execute function public.log_deletion();
