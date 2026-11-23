-- Demo data for the video: 7 reports around the UWS Paisley campus.
-- Run in the SQL Editor AFTER migrations 0001–0006 and after the two demo
-- accounts exist. You run it yourself; the app never does.
--
-- 1. Replace the two emails (find and replace):
--      reporter.demo@uws.ac.uk  → the reporter account
--      estates.demo@uws.ac.uk   → the estates account
-- 2. Run the whole file. Running it again changes nothing (fixed ids,
--    "on conflict do nothing").
-- 3. To remove the demo reports, run the block at the very end on its own.
--
-- No photos: Storage files cannot be made from SQL. Take them live in the
-- video (the "Resolve" with a real "after" photo is the best moment anyway).

begin;

-- Who is who. Stops with a clear message if an email is wrong.
create temporary table demo_people on commit drop as
select
  (select id from public.profiles where email = 'reporter.demo@uws.ac.uk') as reporter,
  (select id from public.profiles where email = 'estates.demo@uws.ac.uk')  as estates;

do $$
begin
  if exists (select 1 from demo_people where reporter is null or estates is null) then
    raise exception 'Demo accounts not found: check the two emails at the top of the file.';
  end if;
  -- New accounts start as reporters; the Estates steps below need the role.
  if not exists (
    select 1 from public.profiles p join demo_people d on p.id = d.estates
    where p.role = 'estates'
  ) then
    raise exception 'The Estates demo account is still a reporter. Run first: update public.profiles set role = ''estates'' where email = ''estates.demo@uws.ac.uk'';';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- The reports, all "new" first (as the app would create them). Run as the
-- admin: the triggers write a "Reported" history line for each.
-- Around 55.8438, -4.4299; 0.0005° of latitude ≈ 55 m.
-- ---------------------------------------------------------------------------
insert into public.reports (
  id, reporter_id, category, title, description,
  lat, lng, accuracy, location_source, heading, heading_absolute, tilt,
  status, created_at, updated_at
)
select v.id::uuid, case v.who when 'estates' then p.estates else p.reporter end,
       v.category, v.title, v.description,
       v.lat, v.lng, v.accuracy, 'gps', v.heading, true, v.tilt,
       'new', now() - v.age, now() - v.age
from demo_people p,
(values
  ('d0000000-0000-4000-8000-000000000001', 'reporter', 'lighting',
   'Street light out by the library entrance', 'Completely dark after 5 pm, the path is hard to see.',
   55.84405, -4.42955, 8, 95, 12, interval '3 days'),
  ('d0000000-0000-4000-8000-000000000002', 'reporter', 'paths',
   'Loose paving slab on the main walkway', 'Rocks when you step on it, easy to trip.',
   55.84352, -4.43021, 6, 210, -35, interval '2 days 4 hours'),
  ('d0000000-0000-4000-8000-000000000003', 'estates', 'litter',
   'Overflowing bin next to the bike shelter', null,
   55.84331, -4.42936, 10, 340, -20, interval '5 hours'),
  ('d0000000-0000-4000-8000-000000000004', 'reporter', 'bike_parking',
   'Bent bike rack stand', 'Two of the stands are bent, bikes cannot be locked.',
   55.84326, -4.42949, 7, 15, -25, interval '1 day 2 hours'),
  ('d0000000-0000-4000-8000-000000000005', 'reporter', 'accessibility',
   'Automatic door at the Storie Street entrance not opening', 'The button does nothing; wheelchair users cannot get in.',
   55.84436, -4.43062, 9, 250, 0, interval '20 hours'),
  ('d0000000-0000-4000-8000-000000000006', 'reporter', 'graffiti',
   'Graffiti on the car park wall', null,
   55.84298, -4.42902, 12, 130, 5, interval '1 hour'),
  ('d0000000-0000-4000-8000-000000000007', 'reporter', 'lighting',
   'Lamp not working near the library', 'Same lamp as before?',
   55.84409, -4.42951, 11, 100, 15, interval '2 days')
) as v(id, who, category, title, description, lat, lng, accuracy, heading, tilt, age)
on conflict (id) do nothing;

-- The "Reported" lines get the report's own time and author, not "now" and
-- "nobody" (the admin running this script).
update public.report_events e
set created_at = r.created_at, changed_by = r.reporter_id
from public.reports r
where e.report_id = r.id
  and r.id::text like 'd0000000-0000-4000-8000-%'
  and e.from_status is null;

-- ---------------------------------------------------------------------------
-- Estates' steps, done AS the Estates account (its id and email in the
-- request claims), so the update guard checks them and the history says
-- who did it — exactly like the app's "Take on" and "Mark as duplicate".
-- ---------------------------------------------------------------------------
select set_config(
  'request.jwt.claims',
  json_build_object('sub', p.estates, 'email', 'estates.demo@uws.ac.uk', 'role', 'authenticated')::text,
  true)
from demo_people p;

-- Take on: two reports in progress, assigned to Estates.
update public.reports r
set status = 'in_progress', assigned_to = p.estates, status_note = null
from demo_people p
where r.id in ('d0000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000005')
  and r.status = 'new';

-- Mark as duplicate: report 7 is the same lamp as report 1.
update public.reports
set status = 'resolved',
    duplicate_of = 'd0000000-0000-4000-8000-000000000001',
    status_note = 'Duplicate of “Street light out by the library entrance”'
where id = 'd0000000-0000-4000-8000-000000000007'
  and status = 'new';

-- Back to the admin for the rest.
select set_config('request.jwt.claims', '', true);

-- Spread Estates' history lines over the last day instead of "just now".
update public.report_events
set created_at = now() - interval '18 hours'
where report_id = 'd0000000-0000-4000-8000-000000000004' and from_status = 'new';
update public.report_events
set created_at = now() - interval '16 hours'
where report_id = 'd0000000-0000-4000-8000-000000000005' and from_status = 'new';
update public.report_events
set created_at = now() - interval '1 day 20 hours'
where report_id = 'd0000000-0000-4000-8000-000000000007' and from_status = 'new';

commit;

-- Check: 7 rows, statuses 4 new · 2 in_progress · 1 resolved.
select title, status, (select email from public.profiles where id = reporter_id) as reporter
from public.reports
where id::text like 'd0000000-0000-4000-8000-%'
order by created_at;


-- ===========================================================================
-- Remove the demo reports (select this block and "Run selected").
-- Their history lines and photo rows go with them (on delete cascade).
-- ===========================================================================
-- delete from public.reports where id::text like 'd0000000-0000-4000-8000-%';
