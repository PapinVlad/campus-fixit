-- 0001 — Who may use the app, and one profile per user.
-- Run first, in the Supabase SQL Editor.

-- ---------------------------------------------------------------------------
-- Allow lists. Only security-definer functions read them, so they have RLS
-- switched on and no policies: nobody can read them through the API.
-- ---------------------------------------------------------------------------
create table public.allowed_domains (
  domain text primary key check (domain = lower(domain))
);

create table public.allowed_emails (
  email text primary key check (email = lower(email)),
  note  text
);

alter table public.allowed_domains enable row level security;
alter table public.allowed_emails  enable row level security;

insert into public.allowed_domains (domain)
values ('studentmail.uws.ac.uk'), ('uws.ac.uk');

-- ---------------------------------------------------------------------------
-- Profiles: one row per auth user, made by the sign-up trigger below.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  full_name  text,
  role       text not null default 'reporter' check (role in ('reporter', 'estates')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- ---------------------------------------------------------------------------
-- Helper functions used by every policy.
-- security definer: they run as their owner, so they can read the allow lists
-- and profiles without being blocked by RLS (and without RLS calling itself).
-- search_path = '': every name is written in full, nothing can be swapped in.
-- ---------------------------------------------------------------------------
create or replace function public.email_is_allowed(p_email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
           select 1 from public.allowed_domains d
           where d.domain = lower(split_part(p_email, '@', 2))
         )
      or exists (
           select 1 from public.allowed_emails e
           where e.email = lower(p_email)
         );
$$;

-- Is the signed-in user (the email inside their token) allowed?
create or replace function public.is_allowed_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.email_is_allowed(auth.jwt() ->> 'email'), false);
$$;

-- Is the signed-in user an allowed Estates member?
create or replace function public.is_estates()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_allowed_user()
     and exists (
           select 1 from public.profiles p
           where p.id = auth.uid() and p.role = 'estates'
         );
$$;

-- Supabase grants EXECUTE on new functions to anon and authenticated, so
-- each grant is set explicitly.
revoke execute on function public.email_is_allowed(text) from public, anon, authenticated;
revoke execute on function public.is_allowed_user()      from public, anon;
revoke execute on function public.is_estates()           from public, anon;
grant  execute on function public.is_allowed_user()      to authenticated;
grant  execute on function public.is_estates()           to authenticated;

-- ---------------------------------------------------------------------------
-- Profile policies. (select auth.uid()) is wrapped in a select so Postgres
-- works it out once per query, not once per row.
-- ---------------------------------------------------------------------------
create policy "Allowed users can read profiles"
  on public.profiles for select
  to authenticated
  using ((select public.is_allowed_user()));

create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()) and (select public.is_allowed_user()))
  with check (id = (select auth.uid()));

-- Only the name can be changed through the API. The role is changed in the
-- dashboard or the SQL Editor, never by the user.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant  update (full_name)     on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Sign-up trigger: every new auth user gets a profile (role 'reporter').
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    lower(new.email),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- "Before User Created" auth hook: refuses a sign-up from any other email
-- before the account exists. Switch it on in the dashboard:
-- Authentication → Hooks → Before User Created → Postgres →
-- public.hook_before_user_created.
-- The message is shown to the user by the app.
-- ---------------------------------------------------------------------------
create or replace function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
begin
  if public.email_is_allowed(event -> 'user' ->> 'email') then
    return '{}'::jsonb;
  end if;

  return jsonb_build_object(
    'error', jsonb_build_object(
      'http_code', 403,
      'message', 'Campus FixIt is for UWS accounts. Use your @studentmail.uws.ac.uk or @uws.ac.uk email.'
    )
  );
end;
$$;

grant usage   on schema public to supabase_auth_admin;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
grant execute on function public.email_is_allowed(text)          to supabase_auth_admin;
revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
