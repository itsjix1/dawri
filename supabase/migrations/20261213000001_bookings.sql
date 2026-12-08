-- =============================================================================
-- Dawri · Phase 4 · Fixed-price services, technicians and bookings
-- =============================================================================
-- What this creates:
--   1. Enums: booking_status, booking_event, time_slot
--   2. services (+ service_templates: which maintenance tasks a service covers)
--   3. technician_profiles (specialties, cities, areas, verified, rating)
--   4. bookings + booking_events (the status timeline)
--   5. RLS + grants: customers see their bookings, technicians their assigned
--      ones, admins everything. Nobody writes bookings directly: only through
--      the functions below, which enforce the rules.
--   6. next_due_after_completion(): the schedule maths in SQL (same rules as
--      src/features/maintenance/schedule.ts), used when a technician finishes a job
--   7. create_booking(), set_booking_status(), reject_booking(), assign_booking()
--      and the internal auto-assignment
--   8. Realtime: bookings and booking_events send live changes to the app
--   9. Seed: 6 fixed-price services (demo technicians: supabase/seed/demo_technicians.sql)
--
-- Status flow (enforced in set_booking_status):
--   pending ─(auto/admin)→ assigned ─tech→ accepted ─tech→ on_the_way ─tech→ done
--   assigned ─tech rejects→ next technician (assigned) or pending
--   pending / assigned ─customer→ cancelled      (any open status ─admin→ cancelled)
--
-- Run once in the Supabase SQL editor, after 20261212000001_maintenance_logs.sql.
-- =============================================================================

-- 1. Enums ------------------------------------------------------------------------
create type public.booking_status as enum ('pending', 'assigned', 'accepted', 'on_the_way', 'done', 'cancelled');
create type public.booking_event  as enum ('created', 'assigned', 'rejected', 'accepted', 'on_the_way', 'done', 'cancelled');
create type public.time_slot      as enum ('morning', 'afternoon', 'evening');

-- 2. Services ------------------------------------------------------------------------
create table public.services (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique check (code ~ '^[a-z0-9_]+$'),
  asset_type       public.asset_type not null,
  title_ar         text not null,
  title_en         text not null,
  description_ar   text not null,
  description_en   text not null,
  -- Fixed, announced price. With per_unit, it is per AC unit (price × units at booking).
  price_iqd        int  not null check (price_iqd between 1000 and 100000000),
  per_unit         boolean not null default false,
  duration_minutes int  not null check (duration_minutes between 15 and 600),
  sort_order       int  not null default 0,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now()
);

create table public.service_templates (
  service_id  uuid not null references public.services (id) on delete cascade,
  template_id uuid not null references public.maintenance_templates (id) on delete cascade,
  primary key (service_id, template_id)
);
create index service_templates_template_idx on public.service_templates (template_id);

-- 3. Technicians ------------------------------------------------------------------------
create table public.technician_profiles (
  id           uuid primary key references public.profiles (id) on delete cascade,
  phone        text check (phone is null or char_length(phone) <= 20),
  bio          text check (bio is null or char_length(bio) <= 500),
  specialties  public.asset_type[] not null default '{}',
  -- City codes as in the app (src/features/bookings/cities.ts), e.g. 'baghdad'
  cities       text[] not null default '{}',
  -- Optional districts they prefer, matched case-insensitively (e.g. 'Karrada')
  areas        text[] not null default '{}',
  is_verified  boolean not null default false,
  is_active    boolean not null default true,
  rating_avg   numeric(2,1) check (rating_avg is null or rating_avg between 1 and 5),
  rating_count int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create trigger technician_profiles_set_updated_at
  before update on public.technician_profiles
  for each row execute function public.set_updated_at();

-- 4. Bookings ----------------------------------------------------------------------------
create table public.bookings (
  id              uuid primary key default gen_random_uuid(),
  customer_id     uuid not null references public.profiles (id) on delete cascade,
  asset_id        uuid not null references public.assets (id) on delete cascade,
  task_id         uuid references public.maintenance_tasks (id) on delete set null,
  service_id      uuid not null references public.services (id),
  technician_id   uuid references public.technician_profiles (id) on delete set null,
  asset_type      public.asset_type not null,
  -- Snapshots, so each side can show them without reading the other's private data:
  price_iqd       int  not null check (price_iqd > 0),   -- the price at booking time
  asset_label     text not null,                         -- e.g. "Toyota Corolla 2018"
  customer_name   text not null default '',
  technician_name text,
  technician_phone text,
  scheduled_date  date not null,
  time_slot       public.time_slot not null,
  city            text not null check (city ~ '^[a-z_]+$'),
  area            text not null check (char_length(trim(area)) between 2 and 60),
  address         text not null check (char_length(trim(address)) between 5 and 300),
  phone           text not null check (phone ~ '^\+?[0-9 ]{7,20}$'),
  notes           text check (notes is null or char_length(notes) <= 500),
  status          public.booking_status not null default 'pending',
  completed_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index bookings_customer_idx   on public.bookings (customer_id, created_at desc);
create index bookings_technician_idx on public.bookings (technician_id, scheduled_date);
create index bookings_task_open_idx  on public.bookings (task_id) where status in ('pending', 'assigned', 'accepted', 'on_the_way');

create trigger bookings_set_updated_at
  before update on public.bookings
  for each row execute function public.set_updated_at();

create table public.booking_events (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null references public.bookings (id) on delete cascade,
  event       public.booking_event not null,
  actor_id    uuid references public.profiles (id) on delete set null,
  -- 'customer' | 'technician' | 'admin' | 'system'
  actor_role  text not null check (actor_role in ('customer', 'technician', 'admin', 'system')),
  note        text check (note is null or char_length(note) <= 300),
  created_at  timestamptz not null default clock_timestamp()
);
create index booking_events_booking_idx on public.booking_events (booking_id, created_at);

-- A finished job's history record points back to its booking.
alter table public.maintenance_logs
  add column booking_id uuid references public.bookings (id) on delete set null;

-- 5. RLS + grants --------------------------------------------------------------------------
alter table public.services            enable row level security;
alter table public.service_templates   enable row level security;
alter table public.technician_profiles enable row level security;
alter table public.bookings            enable row level security;
alter table public.booking_events      enable row level security;

create policy "services: users read active" on public.services
  for select to authenticated using (is_active or public.is_admin());
create policy "services: admins insert" on public.services
  for insert to authenticated with check (public.is_admin());
create policy "services: admins update" on public.services
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "services: admins delete" on public.services
  for delete to authenticated using (public.is_admin());

create policy "service_templates: users read" on public.service_templates
  for select to authenticated using (true);
create policy "service_templates: admins insert" on public.service_templates
  for insert to authenticated with check (public.is_admin());
create policy "service_templates: admins delete" on public.service_templates
  for delete to authenticated using (public.is_admin());

create policy "technician_profiles: self read" on public.technician_profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "technician_profiles: admins read all" on public.technician_profiles
  for select to authenticated using (public.is_admin());
create policy "technician_profiles: admins insert" on public.technician_profiles
  for insert to authenticated with check (public.is_admin());
create policy "technician_profiles: admins update" on public.technician_profiles
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "bookings: customers read own" on public.bookings
  for select to authenticated using (customer_id = (select auth.uid()));
create policy "bookings: technicians read assigned" on public.bookings
  for select to authenticated using (technician_id = (select auth.uid()));
create policy "bookings: admins read all" on public.bookings
  for select to authenticated using (public.is_admin());

create policy "booking_events: read with the booking" on public.booking_events
  for select to authenticated using (
    exists (
      select 1 from public.bookings b
      where b.id = booking_id
        and (b.customer_id = (select auth.uid()) or b.technician_id = (select auth.uid()))
    )
    or public.is_admin()
  );

grant select, insert, update, delete on public.services to authenticated;
grant select, insert, delete on public.service_templates to authenticated;
grant select, insert, update on public.technician_profiles to authenticated;
-- Read only: every change goes through the functions below.
grant select on public.bookings to authenticated;
grant select on public.booking_events to authenticated;

-- 6. The schedule maths in SQL --------------------------------------------------------------
-- Mirrors nextDueAfterCompletion() in src/features/maintenance/schedule.ts for a KNOWN
-- completion (date, and km for cars). Keep both in step; a parity test compares them.
create or replace function public._season_deadline(p_month int, p_year int)
returns date language sql immutable set search_path = '' as $$
  select case when p_month = 1 then make_date(p_year - 1, 12, 31)
              else make_date(p_year, p_month, 1) - 1 end;
$$;

create or replace function public._in_window(p_month int, p_from int, p_to int)
returns boolean language sql immutable set search_path = '' as $$
  select case when p_from <= p_to then p_month between p_from and p_to
              else p_month >= p_from or p_month <= p_to end;
$$;

create or replace function public._move_into_window(p_date date, p_from int, p_to int)
returns date language sql immutable set search_path = '' as $$
  select case
    when public._in_window(extract(month from p_date)::int, p_from, p_to) then p_date
    when extract(month from p_date)::int < p_from then make_date(extract(year from p_date)::int, p_from, 1)
    else make_date(extract(year from p_date)::int + 1, p_from, 1)
  end;
$$;

create or replace function public.next_due_after_completion(
  p_template_id uuid,
  p_done_date   date,
  p_done_km     int,
  p_today       date,
  p_odometer    int,
  out due_date  date,
  out due_km    int
)
language plpgsql
stable
set search_path = ''
as $$
declare
  tpl public.maintenance_templates;
  y   int;
  deadline date;
  this_year int := extract(year from p_today)::int;
begin
  select * into tpl from public.maintenance_templates where id = p_template_id;
  if not found then
    raise exception 'Template not found' using errcode = '22023';
  end if;

  if tpl.trigger = 'season' then
    -- The first deadline that is still relevant and was not covered by this completion
    -- (done up to 180 days early or 60 days late counts).
    for y in (this_year - 1)..(this_year + 3) loop
      deadline := public._season_deadline(tpl.season_month, y);
      if (p_today - deadline) <= 60 and not ((p_done_date - deadline) between -180 and 60) then
        due_date := deadline;
        return;
      end if;
    end loop;
    due_date := public._season_deadline(tpl.season_month, this_year + 1);

  elsif tpl.trigger = 'time' then
    due_date := p_done_date + tpl.interval_days;
    if tpl.active_from_month is not null and tpl.active_to_month is not null then
      due_date := public._move_into_window(due_date, tpl.active_from_month, tpl.active_to_month);
      if due_date < p_today
         and not public._in_window(extract(month from p_today)::int, tpl.active_from_month, tpl.active_to_month) then
        due_date := public._move_into_window(p_today, tpl.active_from_month, tpl.active_to_month);
      end if;
    end if;

  else -- mileage, "whichever comes first"
    due_km := case when p_done_km is not null then p_done_km + tpl.interval_km
                   else coalesce(p_odometer, 0) + tpl.lead_km end;
    if tpl.interval_days is not null and tpl.interval_days > 0 then
      due_date := p_done_date + tpl.interval_days;
    end if;
  end if;
end;
$$;

-- 7. Booking functions ------------------------------------------------------------------------
-- Errors use short codes in the message (e.g. ACCOUNT_REQUIRED) that the app translates.

create or replace function public._baghdad_today()
returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Baghdad')::date;
$$;

-- Picks a technician for a booking: active + verified, right specialty and city, has not
-- rejected this booking. Same district first, then the least busy, then the best rated.
create or replace function public._auto_assign_booking(p_booking_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  b    public.bookings;
  tech record;
begin
  select * into b from public.bookings where id = p_booking_id for update;
  if not found or b.status <> 'pending' then
    return null;
  end if;

  select tp.id, p.full_name, tp.phone into tech
  from public.technician_profiles tp
  join public.profiles p on p.id = tp.id and p.role = 'technician'
  where tp.is_active and tp.is_verified
    and b.asset_type = any (tp.specialties)
    and b.city = any (tp.cities)
    and not exists (
      select 1 from public.booking_events e
      where e.booking_id = b.id and e.event = 'rejected' and e.actor_id = tp.id
    )
  order by
    exists (select 1 from unnest(tp.areas) a where lower(trim(a)) = lower(trim(b.area))) desc,
    (select count(*) from public.bookings o
      where o.technician_id = tp.id and o.status in ('assigned', 'accepted', 'on_the_way')) asc,
    coalesce(tp.rating_avg, 0) desc,
    tp.created_at asc
  limit 1;

  if tech.id is null then
    return null; -- stays pending: an admin can assign later
  end if;

  update public.bookings
  set technician_id = tech.id, technician_name = tech.full_name, technician_phone = tech.phone,
      status = 'assigned'
  where id = b.id;
  insert into public.booking_events (booking_id, event, actor_id, actor_role)
  values (b.id, 'assigned', null, 'system');
  return tech.id;
end;
$$;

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

  -- What the technician sees: "Toyota Corolla 2018" or the home's name.
  select coalesce(c.make || ' ' || c.model || ' ' || c.year, a.name) into label
  from (select 1) x left join public.car_details c on c.asset_id = a.id;

  insert into public.bookings (
    customer_id, asset_id, task_id, service_id, asset_type, price_iqd, asset_label, customer_name,
    scheduled_date, time_slot, city, area, address, phone, notes
  ) values (
    uid, a.id, p_task_id, svc.id, a.type,
    svc.price_iqd * case when svc.per_unit then coalesce(units, 1) else 1 end,
    coalesce(label, a.name),
    coalesce((select full_name from public.profiles where id = uid), ''),
    p_date, p_slot, lower(trim(p_city)), trim(p_area), trim(p_address), trim(p_phone), nullif(trim(p_notes), '')
  )
  returning id into new_id;

  insert into public.booking_events (booking_id, event, actor_id, actor_role)
  values (new_id, 'created', uid, 'customer');

  perform public._auto_assign_booking(new_id);
  return new_id;
end;
$$;

-- The only way to change a booking's status. Checks WHO is calling and whether the
-- change is allowed from the current status.
create or replace function public.set_booking_status(
  p_booking_id uuid,
  p_status     public.booking_status,
  p_note       text default null
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid      uuid := (select auth.uid());
  b        public.bookings;
  role     text;
  allowed  boolean := false;
  svc      public.services;
  lang     public.app_language;
  odo      int;
  v_due_date date;
  v_due_km   int;
  log_id   uuid;
  today    date := public._baghdad_today();
begin
  select * into b from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'BOOKING_NOT_FOUND' using errcode = '42501';
  end if;

  role := case
    when b.technician_id = uid then 'technician'
    when b.customer_id = uid then 'customer'
    when public.is_admin() then 'admin'
    else null
  end;
  if role is null then
    raise exception 'BOOKING_NOT_FOUND' using errcode = '42501';
  end if;

  allowed := case role
    when 'customer'   then p_status = 'cancelled' and b.status in ('pending', 'assigned')
    when 'technician' then (b.status = 'assigned'   and p_status = 'accepted')
                        or (b.status = 'accepted'   and p_status = 'on_the_way')
                        or (b.status = 'on_the_way' and p_status = 'done')
    when 'admin'      then p_status = 'cancelled' and b.status in ('pending', 'assigned', 'accepted', 'on_the_way')
    else false
  end;
  if not allowed then
    raise exception 'INVALID_STATUS_CHANGE' using errcode = 'P0001';
  end if;

  update public.bookings
  set status = p_status,
      completed_at = case when p_status = 'done' then now() else completed_at end
  where id = b.id
  returning * into b;

  insert into public.booking_events (booking_id, event, actor_id, actor_role, note)
  values (b.id, p_status::text::public.booking_event, uid, role, nullif(trim(p_note), ''));

  -- Job done: save it in the customer's history with the booking price and move the
  -- task forward (same as "Mark as done").
  if p_status = 'done' then
    select * into svc from public.services where id = b.service_id;
    select preferred_language into lang from public.profiles where id = b.customer_id;
    select odometer_km into odo from public.car_details where asset_id = b.asset_id;

    if b.task_id is not null then
      select n.due_date, n.due_km into v_due_date, v_due_km from public.next_due_after_completion(
        (select template_id from public.maintenance_tasks where id = b.task_id), today, odo, today, odo
      ) n;
    end if;

    log_id := public._insert_log_and_apply(
      b.customer_id, b.asset_id, b.task_id,
      case when b.task_id is null then (case when lang = 'en' then svc.title_en else svc.title_ar end) end,
      today, odo, b.price_iqd, 'technician', null,
      v_due_date, v_due_km
    );
    update public.maintenance_logs set booking_id = b.id where id = log_id;
  end if;

  return b;
end;
$$;

-- A technician declines an assigned job: it goes to the next suitable technician,
-- or back to "pending" for an admin.
create or replace function public.reject_booking(p_booking_id uuid, p_note text default null)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  b   public.bookings;
begin
  select * into b from public.bookings where id = p_booking_id for update;
  if not found or b.technician_id is distinct from uid then
    raise exception 'BOOKING_NOT_FOUND' using errcode = '42501';
  end if;
  if b.status <> 'assigned' then
    raise exception 'INVALID_STATUS_CHANGE' using errcode = 'P0001';
  end if;

  insert into public.booking_events (booking_id, event, actor_id, actor_role, note)
  values (b.id, 'rejected', uid, 'technician', nullif(trim(p_note), ''));
  update public.bookings
  set status = 'pending', technician_id = null, technician_name = null, technician_phone = null
  where id = b.id;

  perform public._auto_assign_booking(b.id);
  select * into b from public.bookings where id = p_booking_id;
  return b;
end;
$$;

-- Admin: assign (or reassign) a pending/assigned booking to a technician.
create or replace function public.assign_booking(p_booking_id uuid, p_technician_id uuid)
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
  if not found or b.status not in ('pending', 'assigned') then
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
  insert into public.booking_events (booking_id, event, actor_id, actor_role)
  values (b.id, 'assigned', (select auth.uid()), 'admin');
  return b;
end;
$$;

-- Internal helpers are not callable from the API.
revoke execute on function public._auto_assign_booking(uuid) from public, anon, authenticated;
revoke execute on function public.next_due_after_completion(uuid, date, int, date, int) from public, anon, authenticated;
revoke execute on function public._baghdad_today() from public, anon;
grant execute on function public._baghdad_today() to authenticated;

revoke execute on function public.create_booking(uuid, uuid, uuid, date, public.time_slot, text, text, text, text, text) from public, anon;
revoke execute on function public.set_booking_status(uuid, public.booking_status, text) from public, anon;
revoke execute on function public.reject_booking(uuid, text) from public, anon;
revoke execute on function public.assign_booking(uuid, uuid) from public, anon;
grant execute on function public.create_booking(uuid, uuid, uuid, date, public.time_slot, text, text, text, text, text) to authenticated;
grant execute on function public.set_booking_status(uuid, public.booking_status, text) to authenticated;
grant execute on function public.reject_booking(uuid, text) to authenticated;
grant execute on function public.assign_booking(uuid, uuid) to authenticated;

-- 8. Realtime -------------------------------------------------------------------------------------
-- Live status updates: Supabase sends row changes of these tables to subscribed apps.
-- RLS still applies: each user only receives the rows they are allowed to read.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.bookings, public.booking_events;
  end if;
end;
$$;

-- 9. Seed: 6 fixed-price services (typical Baghdad prices, IQD) --------------------------------------
insert into public.services
  (code, asset_type, title_ar, title_en, description_ar, description_en, price_iqd, per_unit, duration_minutes, sort_order)
values
  ('ac_deep_clean', 'home',
   'تنظيف مكيف سبلت عميق', 'AC split deep clean',
   'غسل الوحدة الداخلية والخارجية بالضغط، تنظيف الفلاتر ومجرى الماء، وفحص الغاز. السعر لكل وحدة.',
   'Pressure-wash the indoor and outdoor units, clean the filters and drain, and check the gas. Price per unit.',
   15000, true, 45, 10),
  ('water_tank_clean', 'home',
   'تنظيف وتعقيم خزان الماء', 'Water tank cleaning & disinfection',
   'تفريغ الخزان، إزالة الترسبات، التعقيم بالكلور والشطف. خزان سطح واحد حتى 2000 لتر.',
   'Drain the tank, remove sediment, disinfect with chlorine and rinse. One roof tank up to 2,000 L.',
   35000, false, 120, 20),
  ('water_heater_service', 'home',
   'صيانة سخان الماء', 'Water heater service',
   'تنظيف الترسبات، فحص المقاومة والثرموستات وصمام الأمان، وفحص توصيلات الغاز إن وجدت.',
   'Flush sediment, check the element, thermostat and safety valve, and the gas connections if any.',
   30000, false, 60, 30),
  ('ro_filter_change', 'home',
   'تبديل شمعات فلتر RO', 'RO filter cartridge change',
   'تبديل شمعات الترسيب والكاربون الثلاث (قطع قياسية ضمن السعر) وفحص التسريب.',
   'Replace the three sediment and carbon cartridges (standard parts included) and check for leaks.',
   25000, false, 45, 40),
  ('car_oil_change', 'car',
   'تبديل دهن وفلتر', 'Oil and oil-filter change',
   'دهن محرك أصلي حتى 4 لترات وفلتر دهن جديد، مع فحص السوائل والإطارات. في موقعك.',
   'Genuine engine oil up to 4 L and a new oil filter, plus a fluids and tyre check. At your location.',
   35000, false, 45, 50),
  ('car_ac_check', 'car',
   'فحص مكيف السيارة والتبريد', 'Car AC & cooling check',
   'فحص ضغط غاز المكيف، الكمبروسر، فلتر المقصورة، والراديتر والماء قبل الصيف.',
   'Check AC gas pressure, compressor, cabin filter, radiator and coolant before summer.',
   30000, false, 60, 60);

insert into public.service_templates (service_id, template_id)
select s.id, t.id
from (values
  ('ac_deep_clean', 'home_ac_deep_clean'),
  ('ac_deep_clean', 'home_ac_filter_monthly'),
  ('water_tank_clean', 'home_water_tank_clean'),
  ('water_heater_service', 'home_water_heater_service'),
  ('water_heater_service', 'home_gas_heater_check'),
  ('ro_filter_change', 'home_ro_cartridges'),
  ('car_oil_change', 'car_oil_change'),
  ('car_ac_check', 'car_ac_check'),
  ('car_ac_check', 'car_cooling_system')
) as link(service_code, template_code)
join public.services s on s.code = link.service_code
join public.maintenance_templates t on t.code = link.template_code;
