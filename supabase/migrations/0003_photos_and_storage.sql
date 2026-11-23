-- 0003 — Photo rows, the private Storage bucket and its policies.
-- Run after 0002.

create table public.photos (
  id                uuid primary key,  -- made on the device, like reports.id
  report_id         uuid not null references public.reports (id) on delete cascade,
  kind              text not null default 'before' check (kind in ('before', 'after')),
  storage_path      text not null unique,  -- '{report_id}/{photo_id}.jpg' in bucket report-photos
  source            text not null check (source in ('camera', 'upload')),

  lat               double precision check (lat between -90 and 90),
  lng               double precision check (lng between -180 and 180),
  accuracy          real check (accuracy >= 0),
  location_source   text check (location_source in ('gps', 'manual')),
  heading           real check (heading >= 0 and heading <= 360),
  heading_absolute  boolean not null default false,
  needs_calibration boolean not null default false,
  tilt              real check (tilt between -90 and 90),

  taken_at          timestamptz not null,
  uploaded_by       uuid not null default auth.uid() references public.profiles (id) on delete cascade,

  constraint location_is_complete check (
    (lat is null) = (lng is null) and (lat is null) = (location_source is null)
  ),
  -- The Storage policies find the report from the folder name, so the path
  -- must always be the report's folder.
  constraint storage_path_in_report_folder check (
    storage_path = report_id::text || '/' || id::text || '.jpg'
  )
);

create index photos_report_id_idx on public.photos (report_id);

alter table public.photos enable row level security;

create policy "Allowed users can read photos"
  on public.photos for select
  to authenticated
  using ((select public.is_allowed_user()));

-- "before" photos: the reporter, on their own report, while it is new.
-- "after" photos: Estates, on any report.
create policy "Before photos by the reporter, after photos by Estates"
  on public.photos for insert
  to authenticated
  with check (
    (select public.is_allowed_user())
    and uploaded_by = (select auth.uid())
    and (
      (kind = 'before' and exists (
        select 1 from public.reports r
        where r.id = report_id
          and r.reporter_id = (select auth.uid())
          and r.status = 'new'
      ))
      or (kind = 'after' and (select public.is_estates()))
    )
  );

-- Same rule for removing a photo, and only your own upload.
-- No update policy: a photo row never changes once it is saved.
create policy "Uploaders can remove their photos under the same rule"
  on public.photos for delete
  to authenticated
  using (
    (select public.is_allowed_user())
    and uploaded_by = (select auth.uid())
    and (
      (kind = 'before' and exists (
        select 1 from public.reports r
        where r.id = report_id
          and r.reporter_id = (select auth.uid())
          and r.status = 'new'
      ))
      or (kind = 'after' and (select public.is_estates()))
    )
  );

-- ---------------------------------------------------------------------------
-- Storage: a private bucket (files only through a signed-in request),
-- JPEG only, at most 5 MB (the app compresses to ~1600 px, well below that).
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-photos', 'report-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

create policy "Allowed users can view report photos"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'report-photos'
    and (select public.is_allowed_user())
  );

-- The first folder of the path is the report id: '{report_id}/{photo_id}.jpg'.
create policy "Upload into a report the user may add photos to"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'report-photos'
    and (select public.is_allowed_user())
    and exists (
      select 1 from public.reports r
      where r.id::text = (storage.foldername(name))[1]
        and (
          (r.reporter_id = (select auth.uid()) and r.status = 'new')
          or (select public.is_estates())
        )
    )
  );

-- No update policy: files are never overwritten.
create policy "Uploaders can delete their own files"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'report-photos'
    and owner_id = (select auth.uid())::text
  );
