-- =============================================================================
-- Dawri · Areas without technicians: "Not available yet" + "Notify me"
-- =============================================================================
-- A city is covered for homes (or cars) when at least one ACTIVE, VERIFIED technician
-- with that specialty works there. Customers can't read technician profiles, so:
--   1. is_service_available(asset_type, city): yes/no, nothing else revealed
--   2. create_booking() refuses uncovered cities with NOT_AVAILABLE (the app checks
--      first and shows "Not available in your area yet")
--   3. area_requests: "Notify me" saves (who, home/car, city, district, service) for
--      the admin, one open request per person + type + city
--   4. Admins see the requests (with the person's name and phone) and mark them
--      handled once the area has a technician
--
-- Run once in the Supabase SQL editor, after 20261218000001_service_pricing.sql.
-- =============================================================================

-- 1. Coverage check ------------------------------------------------------------------------------
create or replace function public.is_service_available(p_asset_type public.asset_type, p_city text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.technician_profiles tp
    join public.profiles p on p.id = tp.id and p.role = 'technician'
    where tp.is_active and tp.is_verified
      and p_asset_type = any (tp.specialties)
      and lower(trim(p_city)) = any (tp.cities)
  );
$$;

revoke execute on function public.is_service_available(public.asset_type, text) from public, anon;
grant execute on function public.is_service_available(public.asset_type, text) to authenticated;

-- 2. create_booking(): same as 20261218000001, plus the coverage check ------------------------------
create or replace function public.create_booking(
  p_asset_id   uuid,
  p_task_id    uuid,
  p_service_id uuid,
  p_date       date,
  p_slot       public.time_slot,
  p_city       text,
  p_area       text,
  p_address    text,
  p_phone      text,
  p_notes      text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid     uuid := (select auth.uid());
  a       public.assets;
  svc     public.services;
  units   int;
  label   text;
  today   date := public._baghdad_today();
  v_min   int;
  v_max   int;
  new_id  uuid;
begin
  if uid is null then
    raise exception 'ACCOUNT_REQUIRED' using errcode = '42501';
  end if;
  -- Guests must create an account first (they keep their data when they do).
  if public.is_guest() then
    raise exception 'ACCOUNT_REQUIRED' using errcode = '42501';
  end if;

  select * into a from public.assets where id = p_asset_id and owner_id = uid;
  if not found then
    raise exception 'ASSET_NOT_FOUND' using errcode = '42501';
  end if;

  select * into svc from public.services where id = p_service_id and is_active;
  if not found or svc.asset_type <> a.type then
    raise exception 'SERVICE_UNAVAILABLE' using errcode = '22023';
  end if;

  -- No technician works there yet: the app offers "Notify me" instead.
  if not public.is_service_available(a.type, p_city) then
    raise exception 'NOT_AVAILABLE' using errcode = 'P0001';
  end if;

  if p_task_id is not null then
    if not exists (select 1 from public.maintenance_tasks where id = p_task_id and asset_id = a.id) then
      raise exception 'TASK_NOT_FOUND' using errcode = '22023';
    end if;
    if exists (
      select 1 from public.bookings
      where task_id = p_task_id and status in ('pending', 'assigned', 'accepted', 'on_the_way')
    ) then
      raise exception 'ALREADY_BOOKED' using errcode = '23505';
    end if;
  end if;

  -- From tomorrow up to 30 days ahead (Baghdad time).
  if p_date is null or p_date <= today or p_date > today + 30 then
    raise exception 'INVALID_DATE' using errcode = '22023';
  end if;

  -- Price snapshot (per AC unit for per-unit services).
  select greatest(1, coalesce(h.ac_split_units, 1)) into units from public.home_details h where h.asset_id = a.id;
  units := case when svc.per_unit then coalesce(units, 1) else 1 end;
  v_min := svc.price_iqd * units;
  v_max := case when svc.pricing_type = 'estimated' then svc.price_max_iqd * units end;

  -- What the technician sees: "Toyota Corolla 2018" or the home's name.
  select coalesce(c.make || ' ' || c.model || ' ' || c.year, a.name) into label
  from (select 1) x left join public.car_details c on c.asset_id = a.id;

  insert into public.bookings (
    customer_id, asset_id, task_id, service_id, asset_type, price_iqd, asset_label, customer_name,
    scheduled_date, time_slot, city, area, address, phone, notes,
    pricing_type, price_max_iqd, final_price_iqd
  ) values (
    uid, a.id, p_task_id, svc.id, a.type, v_min,
    coalesce(label, a.name),
    coalesce((select full_name from public.profiles where id = uid), ''),
    p_date, p_slot, lower(trim(p_city)), trim(p_area), trim(p_address), trim(p_phone), nullif(trim(p_notes), ''),
    svc.pricing_type, v_max,
    case when svc.pricing_type = 'fixed' then v_min end   -- estimated: known after the quote
  )
  returning id into new_id;

  insert into public.booking_events (booking_id, event, actor_id, actor_role)
  values (new_id, 'created', uid, 'customer');

  perform public._auto_assign_booking(new_id);
  return new_id;
end;
$$;

-- 3. "Notify me" requests ------------------------------------------------------------------------------
create type public.area_request_status as enum ('open', 'handled');

create table public.area_requests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  asset_type  public.asset_type not null,
  service_id  uuid references public.services (id) on delete set null,
  city        text not null check (city ~ '^[a-z_]+$'),
  area        text check (area is null or char_length(area) between 2 and 60),
  status      public.area_request_status not null default 'open',
  handled_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- One open request per person, home/car and city (asking again just updates it).
create unique index area_requests_one_open
  on public.area_requests (user_id, asset_type, city) where status = 'open';
create index area_requests_status_idx on public.area_requests (status, city, asset_type);

create trigger area_requests_set_updated_at
  before update on public.area_requests
  for each row execute function public.set_updated_at();

alter table public.area_requests enable row level security;

create policy "area_requests: users read own" on public.area_requests
  for select to authenticated using (user_id = (select auth.uid()));
create policy "area_requests: admins read all" on public.area_requests
  for select to authenticated using (public.is_admin());

-- Read only: writes go through the functions below.
grant select on public.area_requests to authenticated;

create or replace function public.request_area_notification(
  p_asset_type public.asset_type,
  p_city       text,
  p_area       text default null,
  p_service_id uuid default null
)
returns public.area_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid    uuid := (select auth.uid());
  v_city text := lower(trim(p_city));
  v_area text := nullif(trim(left(p_area, 60)), '');
  result public.area_requests;
begin
  if uid is null or public.is_guest() then
    raise exception 'ACCOUNT_REQUIRED' using errcode = '42501';
  end if;
  if coalesce(v_city, '') !~ '^[a-z_]+$' then
    raise exception 'INVALID_CITY' using errcode = '22023';
  end if;
  if char_length(v_area) < 2 then
    v_area := null;
  end if;

  insert into public.area_requests (user_id, asset_type, service_id, city, area)
  values (uid, p_asset_type, p_service_id, v_city, v_area)
  on conflict (user_id, asset_type, city) where status = 'open'
  do update set area = coalesce(excluded.area, public.area_requests.area),
                service_id = coalesce(excluded.service_id, public.area_requests.service_id)
  returning * into result;
  return result;
end;
$$;

-- Admin: a technician now covers this city → mark everyone waiting for it as handled.
create or replace function public.admin_handle_area_requests(p_asset_type public.asset_type, p_city text)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  update public.area_requests
  set status = 'handled', handled_at = now()
  where status = 'open' and asset_type = p_asset_type and city = lower(trim(p_city));
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke execute on function public.request_area_notification(public.asset_type, text, text, uuid) from public, anon;
revoke execute on function public.admin_handle_area_requests(public.asset_type, text) from public, anon;
grant execute on function public.request_area_notification(public.asset_type, text, text, uuid) to authenticated;
grant execute on function public.admin_handle_area_requests(public.asset_type, text) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.area_requests;
  end if;
end;
$$;
