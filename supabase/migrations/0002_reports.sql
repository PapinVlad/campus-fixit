-- 0002 — Reports, their policies and the update guard.
-- Run after 0001.

create table public.reports (
  -- Made on the device (crypto.randomUUID), so a report created offline
  -- already has its final id before it is uploaded.
  id                uuid primary key,
  reporter_id       uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  category          text not null check (category in (
                      'lighting', 'furniture', 'paths', 'litter', 'graffiti',
                      'signage', 'accessibility', 'bike_parking', 'other')),
  title             text not null check (char_length(trim(title)) between 1 and 80),
  description       text check (char_length(description) <= 2000),

  lat               double precision check (lat between -90 and 90),
  lng               double precision check (lng between -180 and 180),
  accuracy          real check (accuracy >= 0),  -- metres; null for a point picked on the map
  location_source   text check (location_source in ('gps', 'manual')),
  heading           real check (heading >= 0 and heading <= 360),  -- degrees from north
  heading_absolute  boolean not null default false,  -- measured from north? (view cone, D46)
  needs_calibration boolean not null default false,  -- compass asked for calibration
  tilt              real check (tilt between -90 and 90),  -- 0 = level, + up, − down

  status            text not null default 'new' check (status in ('new', 'in_progress', 'resolved')),
  assigned_to       uuid references public.profiles (id) on delete set null,
  duplicate_of      uuid references public.reports (id) on delete set null,

  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),  -- set by the device: the newer edit wins
  resolved_at       timestamptz,
  resolved_by       uuid references public.profiles (id) on delete set null,

  -- A location is all or nothing: both coordinates and where they came from.
  constraint location_is_complete check (
    (lat is null) = (lng is null) and (lat is null) = (location_source is null)
  ),
  constraint not_duplicate_of_itself check (duplicate_of <> id)
);

create index reports_reporter_id_idx on public.reports (reporter_id);
create index reports_status_idx      on public.reports (status);
create index reports_created_at_idx  on public.reports (created_at desc);

alter table public.reports enable row level security;

-- ---------------------------------------------------------------------------
-- Policies. Several policies for the same action are combined with OR.
-- ---------------------------------------------------------------------------
create policy "Allowed users can read reports"
  on public.reports for select
  to authenticated
  using ((select public.is_allowed_user()));

create policy "Allowed users can add their own new reports"
  on public.reports for insert
  to authenticated
  with check (
    (select public.is_allowed_user())
    and reporter_id = (select auth.uid())
    and status = 'new'
    and assigned_to is null
    and resolved_at is null
    and resolved_by is null
  );

create policy "Reporters can edit their own reports while new"
  on public.reports for update
  to authenticated
  using (
    (select public.is_allowed_user())
    and reporter_id = (select auth.uid())
    and status = 'new'
  )
  with check (reporter_id = (select auth.uid()));

create policy "Estates can update any report"
  on public.reports for update
  to authenticated
  using ((select public.is_estates()))
  with check ((select public.is_estates()));

create policy "Reporters can delete their own reports while new"
  on public.reports for delete
  to authenticated
  using (
    (select public.is_allowed_user())
    and reporter_id = (select auth.uid())
    and status = 'new'
  );

-- ---------------------------------------------------------------------------
-- Update guard. A policy only sees the row, not what changed in it, so this
-- trigger compares the old and the new row:
--   * nobody changes the id, the reporter or the creation time;
--   * only Estates change status, assignment, duplicate link, resolved_*;
--   * Estates on someone else's report change only those fields.
-- It also stamps resolved_at / resolved_by when a report becomes resolved.
-- ---------------------------------------------------------------------------
create or replace function public.guard_report_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  user_id uuid := auth.uid();
begin
  -- No user: the SQL Editor or the dashboard (an admin). No checks.
  if user_id is null then
    return new;
  end if;

  if (new.id, new.reporter_id, new.created_at)
     is distinct from (old.id, old.reporter_id, old.created_at) then
    raise exception 'The id, reporter and creation time of a report cannot change.'
      using errcode = '42501';
  end if;

  if not public.is_estates() then
    if (new.status, new.assigned_to, new.duplicate_of, new.resolved_at, new.resolved_by)
       is distinct from (old.status, old.assigned_to, old.duplicate_of, old.resolved_at, old.resolved_by) then
      raise exception 'Only Estates staff can change the status, assignment or duplicate link.'
        using errcode = '42501';
    end if;
  elsif old.reporter_id <> user_id then
    if (new.category, new.title, new.description, new.lat, new.lng, new.accuracy,
        new.location_source, new.heading, new.heading_absolute, new.needs_calibration, new.tilt)
       is distinct from
       (old.category, old.title, old.description, old.lat, old.lng, old.accuracy,
        old.location_source, old.heading, old.heading_absolute, old.needs_calibration, old.tilt) then
      raise exception 'Estates staff can change the status, assignment and duplicate link, not the report itself.'
        using errcode = '42501';
    end if;
  end if;

  if new.status = 'resolved' and old.status <> 'resolved' then
    new.resolved_at := coalesce(new.resolved_at, now());
    new.resolved_by := user_id;
  elsif new.status <> 'resolved' then
    new.resolved_at := null;
    new.resolved_by := null;
  end if;

  return new;
end;
$$;

create trigger guard_report_update
  before update on public.reports
  for each row execute function public.guard_report_update();
