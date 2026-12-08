-- =============================================================================
-- Dawri · Phase 3 · Maintenance history (logs) and costs
-- =============================================================================
-- What this creates:
--   1. Enum `performed_by` (myself / technician / workshop)
--   2. Table `maintenance_logs`: one row per job done (planned task or unplanned repair)
--   3. RLS + grants: owners READ their logs; all writes go through the functions below
--   4. add_maintenance_log()    "Mark as done" and "Add record"
--      update_maintenance_log() edit a record
--      delete_maintenance_log() delete a record (rolls the task back if it was the latest)
--
-- How "rolling back" works: when a log moves its task forward, it saves the task's
-- previous last-done / next-due values (prev_* columns, `applied_to_task = true`).
-- Deleting that log (if it is still the newest one for the task) puts them back.
-- The app calculates the new due date/km (src/features/maintenance/schedule.ts)
-- and passes it in.
--
-- Run once in the Supabase SQL editor, after 20261211000001_guest_mode.sql.
-- =============================================================================

-- 1. Enum ------------------------------------------------------------------------
create type public.performed_by as enum ('self', 'technician', 'workshop');

-- 2. Table -----------------------------------------------------------------------
create table public.maintenance_logs (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  asset_id      uuid not null references public.assets (id) on delete cascade,
  -- null = an unplanned repair (then `title` is required)
  task_id       uuid references public.maintenance_tasks (id) on delete set null,
  template_id   uuid references public.maintenance_templates (id) on delete set null,
  title         text check (title is null or char_length(trim(title)) between 1 and 120),
  performed_at  date not null,
  odometer_km   int check (odometer_km is null or odometer_km between 0 and 3000000),
  cost_iqd      int check (cost_iqd is null or cost_iqd between 0 and 1000000000),
  performed_by  public.performed_by not null default 'self',
  notes         text check (notes is null or char_length(notes) <= 1000),

  -- Rollback data (see the header). Not writable through the API.
  applied_to_task     boolean not null default false,
  prev_last_done_date date,
  prev_last_done_km   int,
  prev_next_due_date  date,
  prev_next_due_km    int,

  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (task_id is not null or template_id is not null or title is not null)
);

comment on table public.maintenance_logs is 'History of maintenance done, with cost. Writes go through *_maintenance_log() functions.';

create index maintenance_logs_owner_idx on public.maintenance_logs (owner_id, performed_at desc);
create index maintenance_logs_asset_idx on public.maintenance_logs (asset_id, performed_at desc);
create index maintenance_logs_task_idx  on public.maintenance_logs (task_id) where task_id is not null;

create trigger maintenance_logs_set_updated_at
  before update on public.maintenance_logs
  for each row execute function public.set_updated_at();

-- 3. RLS + grants ------------------------------------------------------------------
alter table public.maintenance_logs enable row level security;

create policy "maintenance_logs: owners read own" on public.maintenance_logs
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "maintenance_logs: admins read all" on public.maintenance_logs
  for select to authenticated using (public.is_admin());

-- Read only: inserts/updates/deletes go through the functions below, which check
-- ownership and keep the task in step (no direct write grants on purpose).
grant select on public.maintenance_logs to authenticated;

-- 4a. Internal: save a log and, if it is the newest, move its task forward ----------
-- Not callable from the API. Used by add_maintenance_log() and, in Phase 4, by
-- set_booking_status() when a technician finishes a job.
create or replace function public._insert_log_and_apply(
  p_owner         uuid,
  p_asset_id      uuid,
  p_task_id       uuid,
  p_title         text,
  p_performed_at  date,
  p_km            int,
  p_cost          int,
  p_by            public.performed_by,
  p_notes         text,
  p_next_due_date date,
  p_next_due_km   int
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  task    public.maintenance_tasks;
  apply   boolean := false;
  log_id  uuid;
begin
  if p_task_id is not null then
    select * into task from public.maintenance_tasks where id = p_task_id for update;
    if not found or task.asset_id <> p_asset_id then
      raise exception 'Task does not belong to this asset' using errcode = '22023';
    end if;
    -- Only a record at least as recent as the current "last done" moves the task.
    apply := task.last_done_date is null or p_performed_at >= task.last_done_date;
    if apply and p_next_due_date is null and p_next_due_km is null then
      raise exception 'Next due date or km is required' using errcode = '22023';
    end if;
  end if;

  insert into public.maintenance_logs (
    owner_id, asset_id, task_id, template_id, title, performed_at, odometer_km,
    cost_iqd, performed_by, notes, applied_to_task,
    prev_last_done_date, prev_last_done_km, prev_next_due_date, prev_next_due_km
  ) values (
    p_owner, p_asset_id, p_task_id, task.template_id, nullif(trim(p_title), ''), p_performed_at, p_km,
    p_cost, coalesce(p_by, 'self'), nullif(trim(p_notes), ''), apply,
    case when apply then task.last_done_date end,
    case when apply then task.last_done_km end,
    case when apply then task.next_due_date end,
    case when apply then task.next_due_km end
  )
  returning id into log_id;

  if apply then
    update public.maintenance_tasks
    set last_done_date = p_performed_at,
        last_done_km   = p_km,
        next_due_date  = p_next_due_date,
        next_due_km    = p_next_due_km
    where id = p_task_id;
  end if;

  -- A newer odometer reading on a car also updates the car (never goes backwards).
  if p_km is not null then
    update public.car_details
    set odometer_km = p_km, odometer_updated_at = now()
    where asset_id = p_asset_id and odometer_km < p_km;
  end if;

  return log_id;
end;
$$;

revoke execute on function public._insert_log_and_apply(uuid, uuid, uuid, text, date, int, int, public.performed_by, text, date, int)
  from public, anon, authenticated;

-- 4b. Add a record (also used by "Mark as done") ------------------------------------
create or replace function public.add_maintenance_log(
  p_asset_id      uuid,
  p_task_id       uuid,
  p_title         text,
  p_performed_at  date,
  p_km            int,
  p_cost          int,
  p_by            public.performed_by,
  p_notes         text,
  p_next_due_date date,
  p_next_due_km   int
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null or not exists (select 1 from public.assets where id = p_asset_id and owner_id = uid) then
    raise exception 'Asset not found' using errcode = '42501';
  end if;
  if p_task_id is null and nullif(trim(p_title), '') is null then
    raise exception 'A title is required for an unplanned record' using errcode = '22023';
  end if;
  -- No future dates (Baghdad time).
  if p_performed_at > (now() at time zone 'Asia/Baghdad')::date then
    raise exception 'The date cannot be in the future' using errcode = '22023';
  end if;
  return public._insert_log_and_apply(
    uid, p_asset_id, p_task_id, p_title, p_performed_at, p_km, p_cost, p_by, p_notes,
    p_next_due_date, p_next_due_km
  );
end;
$$;

-- 4c. Edit a record -------------------------------------------------------------------
-- If the record is the one that last moved its task, the task follows the new date/km
-- (the app passes the recalculated due date/km).
create or replace function public.update_maintenance_log(
  p_log_id        uuid,
  p_title         text,
  p_performed_at  date,
  p_km            int,
  p_cost          int,
  p_by            public.performed_by,
  p_notes         text,
  p_next_due_date date,
  p_next_due_km   int
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid    uuid := (select auth.uid());
  log    public.maintenance_logs;
  latest boolean;
begin
  select * into log from public.maintenance_logs where id = p_log_id and owner_id = uid for update;
  if not found then
    raise exception 'Record not found' using errcode = '42501';
  end if;
  if log.task_id is null and log.template_id is null and nullif(trim(p_title), '') is null then
    raise exception 'A title is required for an unplanned record' using errcode = '22023';
  end if;
  if p_performed_at > (now() at time zone 'Asia/Baghdad')::date then
    raise exception 'The date cannot be in the future' using errcode = '22023';
  end if;

  update public.maintenance_logs
  set title = nullif(trim(p_title), ''), performed_at = p_performed_at, odometer_km = p_km,
      cost_iqd = p_cost, performed_by = coalesce(p_by, 'self'), notes = nullif(trim(p_notes), '')
  where id = p_log_id;

  latest := log.applied_to_task and log.task_id is not null and not exists (
    select 1 from public.maintenance_logs o
    where o.task_id = log.task_id and o.applied_to_task and o.id <> log.id
      and (o.performed_at, o.created_at) > (log.performed_at, log.created_at)
  );
  if latest and (p_next_due_date is not null or p_next_due_km is not null) then
    update public.maintenance_tasks
    set last_done_date = p_performed_at, last_done_km = p_km,
        next_due_date = p_next_due_date, next_due_km = p_next_due_km
    where id = log.task_id;
  end if;

  if p_km is not null then
    update public.car_details
    set odometer_km = p_km, odometer_updated_at = now()
    where asset_id = log.asset_id and odometer_km < p_km;
  end if;
end;
$$;

-- 4d. Delete a record ------------------------------------------------------------------
-- If it is the newest record that moved its task, the task goes back to how it was before.
create or replace function public.delete_maintenance_log(p_log_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid    uuid := (select auth.uid());
  log    public.maintenance_logs;
  latest boolean;
begin
  select * into log from public.maintenance_logs where id = p_log_id and owner_id = uid for update;
  if not found then
    raise exception 'Record not found' using errcode = '42501';
  end if;

  latest := log.applied_to_task and log.task_id is not null and not exists (
    select 1 from public.maintenance_logs o
    where o.task_id = log.task_id and o.applied_to_task and o.id <> log.id
      and (o.performed_at, o.created_at) > (log.performed_at, log.created_at)
  );
  if latest then
    update public.maintenance_tasks
    set last_done_date = log.prev_last_done_date,
        last_done_km   = log.prev_last_done_km,
        -- A task must keep a due date or km; fall back to the current one.
        next_due_date  = case when log.prev_next_due_date is null and log.prev_next_due_km is null
                              then next_due_date else log.prev_next_due_date end,
        next_due_km    = case when log.prev_next_due_date is null and log.prev_next_due_km is null
                              then next_due_km else log.prev_next_due_km end
    where id = log.task_id;
  end if;

  delete from public.maintenance_logs where id = p_log_id;
end;
$$;

revoke execute on function public.add_maintenance_log(uuid, uuid, text, date, int, int, public.performed_by, text, date, int) from public, anon;
revoke execute on function public.update_maintenance_log(uuid, text, date, int, int, public.performed_by, text, date, int) from public, anon;
revoke execute on function public.delete_maintenance_log(uuid) from public, anon;
grant execute on function public.add_maintenance_log(uuid, uuid, text, date, int, int, public.performed_by, text, date, int) to authenticated;
grant execute on function public.update_maintenance_log(uuid, text, date, int, int, public.performed_by, text, date, int) to authenticated;
grant execute on function public.delete_maintenance_log(uuid) to authenticated;
