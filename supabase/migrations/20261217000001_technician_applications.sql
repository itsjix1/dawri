-- =============================================================================
-- Dawri · "Join as a technician": applications reviewed by an admin
-- =============================================================================
-- How it works:
--   1. A customer (with an account, not a guest) fills in the form in Settings:
--      specialties, city, districts, phone, years of experience and a short note.
--      apply_as_technician() saves it as a 'pending' application.
--   2. An admin sees pending applications in the Admin tab and approves or rejects
--      them with review_technician_application().
--      Approve → role becomes 'technician' and a VERIFIED technician profile is
--      created from the application (they can receive jobs straight away).
--      Reject  → the applicant sees the admin's reason and may apply again.
--
-- One open (pending) application per person. Nobody writes the table directly.
--
-- Run once in the Supabase SQL editor, after 20261216000001_delete_account.sql.
-- =============================================================================

-- 1. Table -------------------------------------------------------------------------------
create type public.application_status as enum ('pending', 'approved', 'rejected');

create table public.technician_applications (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles (id) on delete cascade,
  full_name        text not null check (char_length(full_name) between 2 and 100),
  phone            text not null check (phone ~ '^\+?[0-9 ]{7,20}$'),
  specialties      public.asset_type[] not null check (cardinality(specialties) between 1 and 2),
  city             text not null check (city ~ '^[a-z_]+$'),
  areas            text[] not null default '{}' check (cardinality(areas) <= 30),
  experience_years int  not null check (experience_years between 0 and 60),
  experience       text check (experience is null or char_length(experience) <= 1000),
  status           public.application_status not null default 'pending',
  admin_note       text check (admin_note is null or char_length(admin_note) <= 300),
  reviewed_by      uuid references public.profiles (id) on delete set null,
  reviewed_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index technician_applications_user_idx on public.technician_applications (user_id, created_at desc);
create index technician_applications_status_idx on public.technician_applications (status, created_at);
-- At most one pending application per person.
create unique index technician_applications_one_pending
  on public.technician_applications (user_id) where status = 'pending';

create trigger technician_applications_set_updated_at
  before update on public.technician_applications
  for each row execute function public.set_updated_at();

-- 2. RLS + grants: read own / admins read all. Writes only through the functions below.
alter table public.technician_applications enable row level security;

create policy "technician_applications: users read own" on public.technician_applications
  for select to authenticated using (user_id = (select auth.uid()));
create policy "technician_applications: admins read all" on public.technician_applications
  for select to authenticated using (public.is_admin());

grant select on public.technician_applications to authenticated;

-- 3. Apply ------------------------------------------------------------------------------------
create or replace function public.apply_as_technician(
  p_full_name        text,
  p_phone            text,
  p_specialties      public.asset_type[],
  p_city             text,
  p_areas            text[],
  p_experience_years int,
  p_experience       text
)
returns public.technician_applications
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid     uuid := (select auth.uid());
  v_role  public.user_role;
  v_areas text[];
  result  public.technician_applications;
begin
  if uid is null or public.is_guest() then
    raise exception 'ACCOUNT_REQUIRED' using errcode = '42501';
  end if;
  select role into v_role from public.profiles where id = uid;
  if v_role = 'technician' then
    raise exception 'ALREADY_TECHNICIAN' using errcode = 'P0001';
  end if;
  if v_role = 'admin' then
    raise exception 'IS_ADMIN' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.technician_applications where user_id = uid and status = 'pending') then
    raise exception 'APPLICATION_PENDING' using errcode = 'P0001';
  end if;

  if char_length(trim(coalesce(p_full_name, ''))) not between 2 and 100 then
    raise exception 'INVALID_NAME' using errcode = '22023';
  end if;
  if coalesce(trim(p_phone), '') !~ '^\+?[0-9 ]{7,20}$' then
    raise exception 'INVALID_PHONE' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_specialties), 0) = 0 then
    raise exception 'INVALID_SPECIALTIES' using errcode = '22023';
  end if;
  if coalesce(p_city, '') !~ '^[a-z_]+$' then
    raise exception 'INVALID_CITY' using errcode = '22023';
  end if;
  if p_experience_years is null or p_experience_years not between 0 and 60 then
    raise exception 'INVALID_EXPERIENCE' using errcode = '22023';
  end if;
  -- Tidy the districts: trimmed, no blanks, no duplicates (ignoring case), at most 30.
  select coalesce(array_agg(x order by x), '{}') into v_areas
  from (
    select distinct on (lower(trim(a))) trim(a) as x
    from unnest(coalesce(p_areas, '{}')) a
    where char_length(trim(a)) between 2 and 60
    order by lower(trim(a)), trim(a)
  ) tidy;
  if cardinality(v_areas) > 30 then
    raise exception 'TOO_MANY_AREAS' using errcode = '22023';
  end if;

  insert into public.technician_applications
    (user_id, full_name, phone, specialties, city, areas, experience_years, experience)
  values (
    uid, trim(p_full_name), trim(p_phone),
    (select array_agg(distinct s) from unnest(p_specialties) s),
    p_city, v_areas, p_experience_years, nullif(trim(left(p_experience, 1000)), '')
  )
  returning * into result;
  return result;
end;
$$;

-- 4. Admin: approve or reject --------------------------------------------------------------------
create or replace function public.review_technician_application(
  p_id      uuid,
  p_approve boolean,
  p_note    text default null
)
returns public.technician_applications
language plpgsql
security definer
set search_path = ''
as $$
declare
  app    public.technician_applications;
  v_role public.user_role;
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  select * into app from public.technician_applications where id = p_id for update;
  if not found then
    raise exception 'APPLICATION_NOT_FOUND' using errcode = '22023';
  end if;
  if app.status <> 'pending' then
    raise exception 'APPLICATION_REVIEWED' using errcode = 'P0001';
  end if;

  if p_approve then
    select role into v_role from public.profiles where id = app.user_id;
    if v_role = 'admin' then
      raise exception 'IS_ADMIN' using errcode = 'P0001';
    end if;
    -- The role change. Users can never do this themselves (see set_user_role()).
    update public.profiles
    set role = 'technician', full_name = app.full_name, phone = app.phone
    where id = app.user_id;
    insert into public.technician_profiles (id, phone, specialties, cities, areas, is_verified, is_active)
    values (app.user_id, app.phone, app.specialties, array[app.city], app.areas, true, true)
    on conflict (id) do update
    set phone = excluded.phone, specialties = excluded.specialties, cities = excluded.cities,
        areas = excluded.areas, is_verified = true, is_active = true;
  end if;

  update public.technician_applications
  set status = case when p_approve then 'approved' else 'rejected' end::public.application_status,
      admin_note = nullif(trim(left(p_note, 300)), ''),
      reviewed_by = (select auth.uid()),
      reviewed_at = now()
  where id = app.id
  returning * into app;
  return app;
end;
$$;

revoke execute on function public.apply_as_technician(text, text, public.asset_type[], text, text[], int, text) from public, anon;
revoke execute on function public.review_technician_application(uuid, boolean, text) from public, anon;
grant execute on function public.apply_as_technician(text, text, public.asset_type[], text, text[], int, text) to authenticated;
grant execute on function public.review_technician_application(uuid, boolean, text) to authenticated;

-- 5. Realtime: the applicant's screen updates when the admin decides; the admin's list
-- updates when someone applies.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.technician_applications;
  end if;
end;
$$;
