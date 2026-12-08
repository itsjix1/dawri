-- Phase 5: "Delete my account".
-- A user deletes their own account and ALL their data, from inside the app, without
-- the service_role key ever leaving the server: this function runs with the rights of
-- its owner (security definer) but only ever deletes the CALLER (auth.uid()).
--
-- Deleting the auth.users row cascades to: profiles → assets → home/car details, tasks,
-- maintenance logs; bookings they made (+ their timeline and rating); their technician
-- profile. Before that we:
--   - delete ratings they gave and recalculate those technicians' averages
--   - (technicians) hand their open jobs to another technician, or back to "pending"

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid     uuid := (select auth.uid());
  tech_id uuid;
  jobs    uuid[];
  job_id  uuid;
begin
  if uid is null then
    raise exception 'NOT_SIGNED_IN' using errcode = '42501';
  end if;

  -- 1. Ratings this user gave: remove them and fix the technicians' averages.
  for tech_id in
    delete from public.ratings where customer_id = uid returning technician_id
  loop
    perform public._recompute_technician_rating(tech_id);
  end loop;

  -- 2. Open jobs assigned to this user as a technician go to someone else.
  select coalesce(array_agg(id), '{}') into jobs
  from public.bookings
  where technician_id = uid and status in ('assigned', 'accepted', 'on_the_way');
  foreach job_id in array jobs loop
    insert into public.booking_events (booking_id, event, actor_id, actor_role, note)
    values (job_id, 'rejected', null, 'system', 'Technician account deleted');
    update public.bookings
    set status = 'pending', technician_id = null, technician_name = null, technician_phone = null
    where id = job_id;
  end loop;
  -- The technician profile must be gone before auto-assignment runs, so it can't pick them.
  delete from public.technician_profiles where id = uid;
  foreach job_id in array jobs loop
    perform public._auto_assign_booking(job_id);
  end loop;

  -- 3. The account itself (everything else follows by "on delete cascade").
  delete from auth.users where id = uid;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
