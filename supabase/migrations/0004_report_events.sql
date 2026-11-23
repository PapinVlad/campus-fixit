-- 0004 — Status history, written only by a trigger.
-- Run after 0003.

create table public.report_events (
  id          bigint generated always as identity primary key,
  report_id   uuid not null references public.reports (id) on delete cascade,
  from_status text,           -- null for the event that records the new report
  to_status   text not null,
  changed_by  uuid references public.profiles (id) on delete set null,
  note        text,           -- free text; nothing fills it yet
  created_at  timestamptz not null default now()
);

create index report_events_report_id_idx on public.report_events (report_id, created_at);

alter table public.report_events enable row level security;

-- Read-only through the API: there is no insert, update or delete policy,
-- so the history cannot be edited by a user.
create policy "Allowed users can read report history"
  on public.report_events for select
  to authenticated
  using ((select public.is_allowed_user()));

-- security definer: the trigger writes the event even though users have no
-- insert policy on this table.
create or replace function public.log_report_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.report_events (report_id, from_status, to_status, changed_by)
    values (new.id, null, new.status, auth.uid());
  elsif new.status is distinct from old.status then
    insert into public.report_events (report_id, from_status, to_status, changed_by)
    values (new.id, old.status, new.status, auth.uid());
  end if;

  return null;  -- AFTER trigger: the return value is ignored
end;
$$;

create trigger log_report_status
  after insert or update of status on public.reports
  for each row execute function public.log_report_status();
