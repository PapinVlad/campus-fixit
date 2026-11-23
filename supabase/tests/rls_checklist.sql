-- RLS checklist — run in the Supabase SQL Editor AFTER the four migrations
-- and after the two demo accounts exist (docs/SUPABASE.md).
--
-- How to use:
--   1. Find and replace the two demo emails below with yours:
--        reporter.demo@uws.ac.uk   → the reporter account
--        estates.demo@uws.ac.uk    → the estates account
--   2. Select ONE test (from "begin;" to "rollback;") and press "Run selected".
--      An error stops the whole run, so never run the file in one go.
--   3. Compare with "Expect". Every test ends with rollback: nothing is kept.
--
-- How the impersonation works: as the admin we put the user's id and email
-- into request.jwt.claims (where auth.uid() and auth.jwt() read them), then
-- switch to the "authenticated" role, so RLS applies exactly as for the app.
--
-- Note: an UPDATE or DELETE that RLS hides is not an error; it says
-- "0 rows affected". An INSERT that RLS refuses IS an error:
-- "new row violates row-level security policy".

-- Fixed test ids (any uuid would do)
--   report A  aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa
--   report B  bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb


-- ===========================================================================
-- R1. Reporter creates their own report.
-- Expect: 1 row, status 'new', reporter_id = the reporter; one 'new' event.
-- ===========================================================================
begin;
select set_config('request.jwt.claims', json_build_object('sub', id, 'email', email, 'role', 'authenticated')::text, true)
from public.profiles where email = 'reporter.demo@uws.ac.uk';
set local role authenticated;

insert into public.reports (id, category, title)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'lighting', 'RLS test: lamp out');

select id, status, reporter_id = auth.uid() as is_mine from public.reports
where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
select from_status, to_status from public.report_events
where report_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
rollback;


-- ===========================================================================
-- R2. Reporter tries to create a report in someone else's name.
-- Expect: ERROR new row violates row-level security policy.
-- ===========================================================================
begin;
select set_config('request.jwt.claims', json_build_object('sub', id, 'email', email, 'role', 'authenticated')::text, true)
from public.profiles where email = 'reporter.demo@uws.ac.uk';
set local role authenticated;

insert into public.reports (id, reporter_id, category, title)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        (select id from public.profiles where email = 'estates.demo@uws.ac.uk'),
        'lighting', 'RLS test: fake owner');
rollback;


-- ===========================================================================
-- R3. Reporter tries to create a report that is already resolved.
-- Expect: ERROR new row violates row-level security policy.
-- ===========================================================================
begin;
select set_config('request.jwt.claims', json_build_object('sub', id, 'email', email, 'role', 'authenticated')::text, true)
from public.profiles where email = 'reporter.demo@uws.ac.uk';
set local role authenticated;

insert into public.reports (id, category, title, status)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'lighting', 'RLS test', 'resolved');
rollback;


-- ===========================================================================
-- R4. Reporter edits the title of their own NEW report.
-- Expect: UPDATE 1, the new title is returned.
-- ===========================================================================
begin;
insert into public.reports (id, reporter_id, category, title)
select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', id, 'lighting', 'RLS test'
from public.profiles where email = 'reporter.demo@uws.ac.uk';

select set_config('request.jwt.claims', json_build_object('sub', id, 'email', email, 'role', 'authenticated')::text, true)
from public.profiles where email = 'reporter.demo@uws.ac.uk';
set local role authenticated;

update public.reports set title = 'RLS test: edited'
where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
returning title;
rollback;


-- ===========================================================================
-- R5. Reporter edits their own report once it is IN PROGRESS.
-- Expect: UPDATE 0 (the row is hidden from the update, no error).
-- ===========================================================================
begin;
insert into public.reports (id, reporter_id, category, title, status)
select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', id, 'lighting', 'RLS test', 'in_progress'
from public.profiles where email = 'reporter.demo@uws.ac.uk';

select set_config('request.jwt.claims', json_build_object('sub', id, 'email', email, 'role', 'authenticated')::text, true)
from public.profiles where email = 'reporter.demo@uws.ac.uk';
set local role authenticated;

update public.reports set title = 'RLS test: too late'
where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
rollback;


-- ===========================================================================
-- R6. Reporter changes the status of their own new report.
-- Expect: ERROR Only Estates staff can change the status, assignment or duplicate link.
-- ===========================================================================
begin;
insert into public.reports (id, reporter_id, category, title)
select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', id, 'lighting', 'RLS test'
from public.profiles where email = 'reporter.demo@uws.ac.uk';

select set_config('request.jwt.claims', json_build_object('sub', id, 'email', email, 'role', 'authenticated')::text, true)
from public.profiles where email = 'reporter.demo@uws.ac.uk';
set local role authenticated;

update public.reports set status = 'resolved'
where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
rollback;


-- ===========================================================================
-- R7. Reporter edits or deletes a report that belongs to Estates.
-- Expect: both UPDATE 0 and DELETE 0. The report is still readable (SELECT 1).
-- ===========================================================================
begin;
insert into public.reports (id, reporter_id, category, title)
select 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', id, 'paths', 'RLS test: not yours'
from public.profiles where email = 'estates.demo@uws.ac.uk';

select set_config('request.jwt.claims', json_build_object('sub', id, 'email', email, 'role', 'authenticated')::text, true)
from public.profiles where email = 'reporter.demo@uws.ac.uk';
set local role authenticated;

update public.reports set title = 'hacked' where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
delete from public.reports where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
select count(*) as still_there from public.reports where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
rollback;


-- ===========================================================================
-- R8. Reporter deletes their own new report.
-- Expect: DELETE 1.
-- ===========================================================================
begin;
insert into public.reports (id, reporter_id, category, title)
select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', id, 'lighting', 'RLS test'
from public.profiles where email = 'reporter.demo@uws.ac.uk';

select set_config('request.jwt.claims', json_build_object('sub', id, 'email', email, 'role', 'authenticated')::text, true)
from public.profiles where email = 'reporter.demo@uws.ac.uk';
set local role authenticated;

delete from public.reports where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
rollback;


-- ===========================================================================
-- R9. Reporter adds an 'after' photo row to their own report.
-- Expect: ERROR new row violates row-level security policy.
-- (A 'before' photo with the same values except kind would succeed.)
-- ===========================================================================
begin;
insert into public.reports (id, reporter_id, category, title)
select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', id, 'lighting', 'RLS test'
from public.profiles where email = 'reporter.demo@uws.ac.uk';

select set_config('request.jwt.claims', json_build_object('sub', id, 'email', email, 'role', 'authenticated')::text, true)
from public.profiles where email = 'reporter.demo@uws.ac.uk';
set local role authenticated;

insert into public.photos (id, report_id, kind, storage_path, source, taken_at)
values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'after',
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/cccccccc-cccc-4ccc-8ccc-cccccccccccc.jpg',
        'camera', now());
rollback;


-- ===========================================================================
-- R10. Reporter makes themselves Estates.
-- Expect: ERROR permission denied for table profiles (only full_name may change).
-- ===========================================================================
begin;
select set_config('request.jwt.claims', json_build_object('sub', id, 'email', email, 'role', 'authenticated')::text, true)
from public.profiles where email = 'reporter.demo@uws.ac.uk';
set local role authenticated;

update public.profiles set role = 'estates' where id = auth.uid();
rollback;


-- ===========================================================================
-- E1. Estates moves someone's report to in_progress, assigns themselves,
--     then resolves it.
-- Expect: both UPDATE 1; resolved_by = estates, resolved_at set;
--         events: null→new, new→in_progress, in_progress→resolved.
-- ===========================================================================
begin;
insert into public.reports (id, reporter_id, category, title)
select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', id, 'lighting', 'RLS test'
from public.profiles where email = 'reporter.demo@uws.ac.uk';

select set_config('request.jwt.claims', json_build_object('sub', id, 'email', email, 'role', 'authenticated')::text, true)
from public.profiles where email = 'estates.demo@uws.ac.uk';
set local role authenticated;

update public.reports set status = 'in_progress', assigned_to = auth.uid()
where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
update public.reports set status = 'resolved'
where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

select status, resolved_by = auth.uid() as resolved_by_me, resolved_at is not null as has_time
from public.reports where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
select from_status, to_status from public.report_events
where report_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' order by id;
rollback;


-- ===========================================================================
-- E2. Estates rewrites the title of someone else's report.
-- Expect: ERROR Estates staff can change the status, assignment and duplicate link, not the report itself.
-- ===========================================================================
begin;
insert into public.reports (id, reporter_id, category, title)
select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', id, 'lighting', 'RLS test'
from public.profiles where email = 'reporter.demo@uws.ac.uk';

select set_config('request.jwt.claims', json_build_object('sub', id, 'email', email, 'role', 'authenticated')::text, true)
from public.profiles where email = 'estates.demo@uws.ac.uk';
set local role authenticated;

update public.reports set title = 'Rewritten by Estates'
where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
rollback;


-- ===========================================================================
-- E3. Estates marks one report as a duplicate of another.
-- Expect: UPDATE 1.
-- ===========================================================================
begin;
insert into public.reports (id, reporter_id, category, title)
select r.id, p.id, 'lighting', 'RLS test'
from public.profiles p,
     (values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid), ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid)) as r(id)
where p.email = 'reporter.demo@uws.ac.uk';

select set_config('request.jwt.claims', json_build_object('sub', id, 'email', email, 'role', 'authenticated')::text, true)
from public.profiles where email = 'estates.demo@uws.ac.uk';
set local role authenticated;

update public.reports set duplicate_of = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
returning duplicate_of;
rollback;


-- ===========================================================================
-- E4. Estates adds an 'after' photo row to someone else's in-progress report.
-- Expect: INSERT 1.
-- ===========================================================================
begin;
insert into public.reports (id, reporter_id, category, title, status)
select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', id, 'lighting', 'RLS test', 'in_progress'
from public.profiles where email = 'reporter.demo@uws.ac.uk';

select set_config('request.jwt.claims', json_build_object('sub', id, 'email', email, 'role', 'authenticated')::text, true)
from public.profiles where email = 'estates.demo@uws.ac.uk';
set local role authenticated;

insert into public.photos (id, report_id, kind, storage_path, source, taken_at)
values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'after',
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/cccccccc-cccc-4ccc-8ccc-cccccccccccc.jpg',
        'camera', now())
returning kind;
rollback;


-- ===========================================================================
-- E5. Estates deletes someone else's report.
-- Expect: DELETE 0 (Estates has no delete rule).
-- ===========================================================================
begin;
insert into public.reports (id, reporter_id, category, title)
select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', id, 'lighting', 'RLS test'
from public.profiles where email = 'reporter.demo@uws.ac.uk';

select set_config('request.jwt.claims', json_build_object('sub', id, 'email', email, 'role', 'authenticated')::text, true)
from public.profiles where email = 'estates.demo@uws.ac.uk';
set local role authenticated;

delete from public.reports where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
rollback;


-- ===========================================================================
-- X1. A signed-in user whose email is NOT allowed (e.g. removed from
--     allowed_emails, or a Gmail account made before the hook was on).
-- Expect: every count is 0, the insert fails with an RLS error.
-- ===========================================================================
begin;
insert into public.reports (id, reporter_id, category, title)
select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', id, 'lighting', 'RLS test'
from public.profiles where email = 'reporter.demo@uws.ac.uk';

select set_config('request.jwt.claims',
  json_build_object('sub', gen_random_uuid(), 'email', 'someone@gmail.com', 'role', 'authenticated')::text, true);
set local role authenticated;

select (select count(*) from public.reports)  as reports,
       (select count(*) from public.photos)   as photos,
       (select count(*) from public.profiles) as profiles,
       public.is_allowed_user()               as allowed;
insert into public.reports (id, category, title)
values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'lighting', 'RLS test: outsider');
rollback;


-- ===========================================================================
-- X2. Not signed in at all (the anon key alone).
-- Expect: 0 reports, 0 profiles.
-- ===========================================================================
begin;
set local role anon;
select (select count(*) from public.reports)  as reports,
       (select count(*) from public.profiles) as profiles;
rollback;
