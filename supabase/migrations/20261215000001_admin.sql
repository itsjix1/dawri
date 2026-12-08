-- Phase 5: admin tools.
-- Admins (profiles.role = 'admin') manage services, technicians, bookings and the
-- maintenance templates from the app. Services and templates are edited directly
-- (RLS policies from earlier migrations already allow admins only). Technicians and
-- bookings go through the functions below, which check is_admin() themselves.
--
--   1. admin_add_technician(email): turn an existing account into a technician
--   2. admin_update_technician(...): details, verified, active; switching a technician
--      off hands their not-yet-accepted jobs to someone else
--   3. admin_remove_technician(id): back to customer
--   4. assign_booking(...) now also reassigns accepted jobs and takes a reason
--
-- To make your own account an admin, run once in the SQL Editor (it bypasses RLS):
--   update public.profiles set role = 'admin'
--   where id = (select id from auth.users where email = 'you@example.com');

-- Hands a technician's open "assigned" jobs (not accepted yet) to the next technician.
create or replace function public._release_assigned_jobs(p_technician_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  job_id uuid;
begin
  for job_id in
    select id from public.bookings where technician_id = p_technician_id and status = 'assigned'
  loop
    -- Logged like a rejection, so auto-assignment skips this technician.
    insert into public.booking_events (booking_id, event, actor_id, actor_role, note)
    values (job_id, 'rejected', p_technician_id, 'system', p_note);
    update public.bookings
    set status = 'pending', technician_id = null, technician_name = null, technician_phone = null
    where id = job_id;
    perform public._auto_assign_booking(job_id);
  end loop;
end;
$$;

-- 1. Add a technician by email ---------------------------------------------------------------
create or replace function public.admin_add_technician(p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid;
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  select u.id into uid
  from auth.users u
  where lower(u.email) = lower(trim(p_email)) and coalesce(u.is_anonymous, false) = false;
  if uid is null then
    raise exception 'USER_NOT_FOUND' using errcode = '22023';
  end if;
  if exists (select 1 from public.profiles where id = uid and role = 'admin') then
    raise exception 'IS_ADMIN' using errcode = '22023';
  end if;

  update public.profiles set role = 'technician' where id = uid;
  -- New technicians start unverified: they get no jobs until an admin verifies them.
  insert into public.technician_profiles (id, phone, is_verified, is_active)
  select uid, p.phone, false, true from public.profiles p where p.id = uid
  on conflict (id) do update set is_active = true;
  return uid;
end;
$$;

-- 2. Update a technician --------------------------------------------------------------------------
create or replace function public.admin_update_technician(
  p_id          uuid,
  p_full_name   text,
  p_phone       text,
  p_specialties public.asset_type[],
  p_cities      text[],
  p_areas       text[],
  p_is_verified boolean,
  p_is_active   boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_areas text[];
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if not exists (select 1 from public.technician_profiles where id = p_id) then
    raise exception 'TECHNICIAN_NOT_FOUND' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_full_name, ''))) not between 2 and 100 then
    raise exception 'INVALID_NAME' using errcode = '22023';
  end if;
  if p_phone is not null and p_phone !~ '^\+?[0-9 ]{7,20}$' then
    raise exception 'INVALID_PHONE' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(coalesce(p_cities, '{}')) c where c !~ '^[a-z_]+$') then
    raise exception 'INVALID_CITY' using errcode = '22023';
  end if;
  -- Tidy the districts: trimmed, no blanks, no duplicates, at most 30.
  select coalesce(array_agg(distinct trim(a)), '{}') into v_areas
  from unnest(coalesce(p_areas, '{}')) a where char_length(trim(a)) between 2 and 60;
  if cardinality(v_areas) > 30 then
    raise exception 'TOO_MANY_AREAS' using errcode = '22023';
  end if;

  update public.profiles set full_name = trim(p_full_name), phone = nullif(trim(p_phone), '') where id = p_id;
  update public.technician_profiles
  set phone = nullif(trim(p_phone), ''),
      specialties = coalesce(p_specialties, '{}'),
      cities = coalesce(p_cities, '{}'),
      areas = v_areas,
      is_verified = p_is_verified,
      is_active = p_is_active
  where id = p_id;

  -- Name/phone shown on their open jobs.
  update public.bookings
  set technician_name = trim(p_full_name), technician_phone = nullif(trim(p_phone), '')
  where technician_id = p_id and status in ('assigned', 'accepted', 'on_the_way');

  if not p_is_active or not p_is_verified then
    perform public._release_assigned_jobs(p_id, 'Technician unavailable');
  end if;
end;
$$;

-- 3. Remove a technician (back to customer) ----------------------------------------------------------
create or replace function public.admin_remove_technician(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  update public.technician_profiles set is_active = false where id = p_id;
  update public.profiles set role = 'customer' where id = p_id and role = 'technician';
  perform public._release_assigned_jobs(p_id, 'Technician unavailable');
end;
$$;

-- 4. Reassign: also accepted jobs (e.g. the technician fell ill), with a reason ---------------------
drop function public.assign_booking(uuid, uuid);

create or replace function public.assign_booking(p_booking_id uuid, p_technician_id uuid, p_note text default null)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  b    public.bookings;
  tech record;
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  select * into b from public.bookings where id = p_booking_id for update;
  if not found or b.status not in ('pending', 'assigned', 'accepted') then
    raise exception 'INVALID_STATUS_CHANGE' using errcode = 'P0001';
  end if;
  select tp.id, p.full_name, tp.phone into tech
  from public.technician_profiles tp join public.profiles p on p.id = tp.id and p.role = 'technician'
  where tp.id = p_technician_id and tp.is_active;
  if tech.id is null then
    raise exception 'TECHNICIAN_NOT_FOUND' using errcode = '22023';
  end if;

  update public.bookings
  set technician_id = tech.id, technician_name = tech.full_name, technician_phone = tech.phone, status = 'assigned'
  where id = b.id
  returning * into b;
  insert into public.booking_events (booking_id, event, actor_id, actor_role, note)
  values (b.id, 'assigned', (select auth.uid()), 'admin', nullif(trim(left(p_note, 300)), ''));
  return b;
end;
$$;

revoke execute on function public._release_assigned_jobs(uuid, text) from public, anon, authenticated;
revoke execute on function public.admin_add_technician(text) from public, anon;
revoke execute on function public.admin_update_technician(uuid, text, text, public.asset_type[], text[], text[], boolean, boolean) from public, anon;
revoke execute on function public.admin_remove_technician(uuid) from public, anon;
revoke execute on function public.assign_booking(uuid, uuid, text) from public, anon;
grant execute on function public.admin_add_technician(text) to authenticated;
grant execute on function public.admin_update_technician(uuid, text, text, public.asset_type[], text[], text[], boolean, boolean) to authenticated;
grant execute on function public.admin_remove_technician(uuid) to authenticated;
grant execute on function public.assign_booking(uuid, uuid, text) to authenticated;
