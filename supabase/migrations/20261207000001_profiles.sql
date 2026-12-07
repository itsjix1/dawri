-- =============================================================================
-- Wiqaya · Phase 1 · Profiles, roles and Row Level Security
-- =============================================================================
-- What this creates:
--   1. Enums `user_role` and `app_language`
--   2. Table `public.profiles` (one row per auth user)
--   3. Trigger: a profile is created automatically when someone signs up
--   4. Helper `public.is_admin()` used by RLS policies in all later phases
--   5. RLS policies: users see/edit only their own profile; admins see/edit all
--   6. Column privileges: users can NOT change their own `role`
--   7. `public.set_user_role()` so an admin (only) can change someone's role
-- Safe to read top-to-bottom; run it once in the Supabase SQL editor.
-- =============================================================================

-- 1. Enums -------------------------------------------------------------------
create type public.user_role as enum ('customer', 'technician', 'admin');
create type public.app_language as enum ('ar', 'en');

-- 2. Table -------------------------------------------------------------------
create table public.profiles (
  id                   uuid primary key references auth.users (id) on delete cascade,
  full_name            text not null default '' check (char_length(full_name) <= 100),
  phone                text check (phone is null or char_length(phone) <= 20),
  city                 text check (city is null or char_length(city) <= 60),
  role                 public.user_role not null default 'customer',
  preferred_language   public.app_language not null default 'ar',
  reminder_days_before int not null default 7 check (reminder_days_before between 0 and 60),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

comment on table public.profiles is 'App-level user data. 1:1 with auth.users.';

create index profiles_role_idx on public.profiles (role);

-- Keep `updated_at` fresh on every update (reused by later tables).
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 3. Auto-create a profile on sign-up ------------------------------------------
-- The app passes `full_name` and `preferred_language` in signUp({ options: { data } }).
-- `security definer` = runs with the function owner's rights, so it can insert
-- even though normal users have no INSERT permission on profiles.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, preferred_language)
  values (
    new.id,
    coalesce(left(trim(new.raw_user_meta_data ->> 'full_name'), 100), ''),
    case when new.raw_user_meta_data ->> 'preferred_language' = 'en'
         then 'en'::public.app_language
         else 'ar'::public.app_language end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4. Helper: is the current user an admin? -------------------------------------
-- `security definer` lets it read profiles without triggering RLS recursion.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

-- 5. Row Level Security ----------------------------------------------------------
-- With RLS on and no matching policy, a query returns nothing / changes nothing.
alter table public.profiles enable row level security;

create policy "profiles: users read own"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()));

create policy "profiles: admins read all"
  on public.profiles for select
  to authenticated
  using (public.is_admin());

create policy "profiles: users update own"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "profiles: admins update all"
  on public.profiles for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- No INSERT/DELETE policies: rows are created by the trigger above and removed
-- automatically when the auth user is deleted (on delete cascade).

-- 6. Column privileges: nobody can change `role` through the API -----------------
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, phone, city, preferred_language, reminder_days_before)
  on public.profiles to authenticated;

-- 7. Admin-only role changes -----------------------------------------------------
create or replace function public.set_user_role(target_user uuid, new_role public.user_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can change roles' using errcode = '42501';
  end if;
  update public.profiles set role = new_role where id = target_user;
end;
$$;

-- Internal functions should not be callable from the public API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.set_user_role(uuid, public.user_role) from public, anon;
grant execute on function public.set_user_role(uuid, public.user_role) to authenticated;
