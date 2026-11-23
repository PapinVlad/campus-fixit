-- 0006 — Estates workflow rules (S4b).
-- Run after 0005.
--
-- 1. A note travels with a status change (Reopen needs one) and lands in
--    report_events.note.
-- 2. The server, not only the app, insists on the evidence:
--      → resolved   needs an "after" photo, unless it is closed as a duplicate
--      resolved →   (reopen) needs a note

alter table public.reports add column status_note text;

-- ---------------------------------------------------------------------------
-- The update guard from 0002, extended. Only the new parts are commented.
-- ---------------------------------------------------------------------------
create or replace function public.guard_report_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  user_id uuid := auth.uid();
begin
  if user_id is null then
    return new;
  end if;

  if (new.id, new.reporter_id, new.created_at)
     is distinct from (old.id, old.reporter_id, old.created_at) then
    raise exception 'The id, reporter and creation time of a report cannot change.'
      using errcode = '42501';
  end if;

  if not public.is_estates() then
    -- status_note joins the fields only Estates may set.
    if (new.status, new.assigned_to, new.duplicate_of, new.resolved_at, new.resolved_by, new.status_note)
       is distinct from (old.status, old.assigned_to, old.duplicate_of, old.resolved_at, old.resolved_by, old.status_note) then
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

  -- Resolving needs evidence: an "after" photo already on the server (the
  -- app uploads it before the status), or a duplicate link.
  if new.status = 'resolved' and old.status <> 'resolved'
     and new.duplicate_of is null
     and not exists (
       select 1 from public.photos p
       where p.report_id = new.id and p.kind = 'after'
     ) then
    raise exception 'An "after" photo is needed to resolve a report.'
      using errcode = '23514';
  end if;

  -- Reopening a resolved report needs a reason.
  if old.status = 'resolved' and new.status <> 'resolved'
     and coalesce(trim(new.status_note), '') = '' then
    raise exception 'A note is needed to reopen a report.'
      using errcode = '23514';
  end if;

  if new.status = 'resolved' and old.status <> 'resolved' then
    new.resolved_at := coalesce(new.resolved_at, now());
    new.resolved_by := user_id;
  elsif new.status <> 'resolved' then
    new.resolved_at := null;
    new.resolved_by := null;
    -- A reopened report is no longer closed as a duplicate.
    new.duplicate_of := null;
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- The status history from 0004, now with the note.
-- ---------------------------------------------------------------------------
create or replace function public.log_report_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.report_events (report_id, from_status, to_status, changed_by, note)
    values (new.id, null, new.status, auth.uid(), new.status_note);
  elsif new.status is distinct from old.status then
    insert into public.report_events (report_id, from_status, to_status, changed_by, note)
    values (new.id, old.status, new.status, auth.uid(), new.status_note);
  end if;

  return null;
end;
$$;
