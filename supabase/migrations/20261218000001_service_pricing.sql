-- =============================================================================
-- Dawri · Pricing: fixed or estimated services, and technician quotes
-- =============================================================================
-- Each service is now either:
--   fixed     → one announced price (as before). The booking's final price is known.
--   estimated → a range (price_iqd = minimum, price_max_iqd = maximum). After
--               inspecting, the technician sends a final QUOTE in the app; the customer
--               must APPROVE it before the work can be finished. Rejecting it cancels
--               the booking. The approved price is what goes into the history.
--
-- What this changes:
--   1. services.pricing_type + price_max_iqd
--   2. bookings: pricing_type, price_max_iqd (range snapshot), final_price_iqd and the
--      quote (quote_iqd, quote_note, quote_status, quoted_at, quote_decided_at)
--   3. New timeline events: quoted, quote_approved, quote_rejected
--   4. create_booking(): snapshots the pricing
--   5. send_quote() (technician) and respond_to_quote() (customer)
--   6. set_booking_status(): "done" needs an approved quote for estimated services, and
--      the history record uses the final price
--   7. If a job moves to another technician before the customer approved a quote, the
--      old quote is cleared (the new technician inspects and quotes again)
--
-- Run once in the Supabase SQL editor, after 20261217000001_technician_applications.sql.
-- =============================================================================

-- 1. Services ------------------------------------------------------------------------------------
create type public.pricing_type as enum ('fixed', 'estimated');
create type public.quote_status as enum ('none', 'sent', 'approved', 'rejected');

alter table public.services
  add column pricing_type  public.pricing_type not null default 'fixed',
  add column price_max_iqd int,
  add constraint services_price_range_check check (
    (pricing_type = 'fixed' and price_max_iqd is null)
    or (pricing_type = 'estimated' and price_max_iqd is not null
        and price_max_iqd between price_iqd and 100000000)
  );

comment on column public.services.price_iqd is 'Fixed price, or the MINIMUM of the range for estimated services.';

-- 2. Bookings ------------------------------------------------------------------------------------
alter table public.bookings
  add column pricing_type     public.pricing_type not null default 'fixed',
  add column price_max_iqd    int check (price_max_iqd is null or price_max_iqd >= price_iqd),
  add column final_price_iqd  int check (final_price_iqd is null or final_price_iqd > 0),
  add column quote_iqd        int check (quote_iqd is null or quote_iqd between 1000 and 100000000),
  add column quote_note       text check (quote_note is null or char_length(quote_note) <= 500),
  add column quote_status     public.quote_status not null default 'none',
  add column quoted_at        timestamptz,
  add column quote_decided_at timestamptz;

comment on column public.bookings.price_iqd is 'At booking: the fixed price, or the minimum of the estimate.';
comment on column public.bookings.final_price_iqd is 'What the customer pays: the fixed price, or the approved quote.';

-- Existing bookings were all fixed price.
update public.bookings set final_price_iqd = price_iqd where final_price_iqd is null;

-- 3. Timeline events ----------------------------------------------------------------------------------
alter type public.booking_event add value if not exists 'quoted';
alter type public.booking_event add value if not exists 'quote_approved';
alter type public.booking_event add value if not exists 'quote_rejected';

-- 4. create_booking(): same as before, plus the pricing snapshot ------------------------------------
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

-- 5a. The technician sends (or corrects) the final price after inspecting ----------------------------
create or replace function public.send_quote(p_booking_id uuid, p_amount int, p_note text default null)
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
  if b.pricing_type <> 'estimated' then
    raise exception 'FIXED_PRICE' using errcode = 'P0001';
  end if;
  -- After accepting the job, and until the customer approved a quote.
  if b.status not in ('accepted', 'on_the_way') or b.quote_status not in ('none', 'sent') then
    raise exception 'INVALID_STATUS_CHANGE' using errcode = 'P0001';
  end if;
  if p_amount is null or p_amount not between 1000 and 100000000 then
    raise exception 'INVALID_QUOTE' using errcode = '22023';
  end if;

  update public.bookings
  set quote_iqd = p_amount, quote_note = nullif(trim(left(p_note, 500)), ''),
      quote_status = 'sent', quoted_at = now(), quote_decided_at = null
  where id = b.id
  returning * into b;

  insert into public.booking_events (booking_id, event, actor_id, actor_role, note)
  values (b.id, 'quoted', uid, 'technician', p_amount::text);
  return b;
end;
$$;

-- 5b. The customer approves (work may start, price is final) or rejects (booking cancelled) -------------
create or replace function public.respond_to_quote(p_booking_id uuid, p_approve boolean, p_note text default null)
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
  if not found or b.customer_id is distinct from uid then
    raise exception 'BOOKING_NOT_FOUND' using errcode = '42501';
  end if;
  if b.quote_status <> 'sent' or b.status not in ('accepted', 'on_the_way') then
    raise exception 'INVALID_STATUS_CHANGE' using errcode = 'P0001';
  end if;

  if p_approve then
    update public.bookings
    set quote_status = 'approved', final_price_iqd = quote_iqd, quote_decided_at = now()
    where id = b.id
    returning * into b;
    insert into public.booking_events (booking_id, event, actor_id, actor_role, note)
    values (b.id, 'quote_approved', uid, 'customer', b.quote_iqd::text);
  else
    update public.bookings
    set quote_status = 'rejected', quote_decided_at = now(), status = 'cancelled'
    where id = b.id
    returning * into b;
    insert into public.booking_events (booking_id, event, actor_id, actor_role, note)
    values (b.id, 'quote_rejected', uid, 'customer', nullif(trim(left(p_note, 300)), ''));
    insert into public.booking_events (booking_id, event, actor_id, actor_role)
    values (b.id, 'cancelled', uid, 'customer');
  end if;
  return b;
end;
$$;

-- 6. set_booking_status(): same rules as before, plus the quote check on "done" ----------------------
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

  -- Estimated services: no finishing before the customer approved the final price.
  if p_status = 'done' and b.pricing_type = 'estimated' and b.quote_status <> 'approved' then
    raise exception 'QUOTE_REQUIRED' using errcode = 'P0001';
  end if;

  update public.bookings
  set status = p_status,
      completed_at = case when p_status = 'done' then now() else completed_at end
  where id = b.id
  returning * into b;

  insert into public.booking_events (booking_id, event, actor_id, actor_role, note)
  values (b.id, p_status::text::public.booking_event, uid, role, nullif(trim(p_note), ''));

  -- Job done: save it in the customer's history with the FINAL price and move the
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
      today, odo, coalesce(b.final_price_iqd, b.price_iqd), 'technician', null,
      v_due_date, v_due_km
    );
    update public.maintenance_logs set booking_id = b.id where id = log_id;
  end if;

  return b;
end;
$$;

-- 7. A new technician quotes again: clear a quote the customer hasn't approved yet ---------------------
create or replace function public._reset_quote_on_reassign()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.technician_id is distinct from old.technician_id and new.quote_status = 'sent' then
    new.quote_status := 'none';
    new.quote_iqd := null;
    new.quote_note := null;
    new.quoted_at := null;
  end if;
  return new;
end;
$$;

create trigger bookings_reset_quote_on_reassign
  before update of technician_id on public.bookings
  for each row execute function public._reset_quote_on_reassign();

revoke execute on function public._reset_quote_on_reassign() from public, anon, authenticated;
revoke execute on function public.send_quote(uuid, int, text) from public, anon;
revoke execute on function public.respond_to_quote(uuid, boolean, text) from public, anon;
grant execute on function public.send_quote(uuid, int, text) to authenticated;
grant execute on function public.respond_to_quote(uuid, boolean, text) to authenticated;

-- 8. Demo: one estimated service per asset type (admins can add more in the app) ---------------------
insert into public.services
  (code, asset_type, title_ar, title_en, description_ar, description_en,
   price_iqd, price_max_iqd, pricing_type, per_unit, duration_minutes, sort_order)
values
  ('ac_repair', 'home',
   'تصليح مكيف (حسب الفحص)', 'AC repair (after inspection)',
   'الفني يفحص المكيف ويرسل لك السعر النهائي في التطبيق قبل البدء. السعر يشمل الأجور، والقطع حسب الحاجة.',
   'The technician inspects the AC and sends you the final price in the app before starting. Labour included; parts as needed.',
   20000, 150000, 'estimated', false, 90, 15),
  ('car_brake_service', 'car',
   'صيانة البريكات (حسب الفحص)', 'Brake service (after inspection)',
   'فحص الفحمات والديسكات وسائل البريك، ثم يرسل الفني السعر النهائي في التطبيق قبل البدء.',
   'Check pads, discs and brake fluid; the technician then sends the final price in the app before starting.',
   25000, 120000, 'estimated', false, 90, 55)
on conflict (code) do nothing;
