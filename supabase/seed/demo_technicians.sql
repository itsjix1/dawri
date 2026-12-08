-- =============================================================================
-- Dawri · DEMO DATA: 3 technicians for testing (not a migration: run by hand)
-- =============================================================================
-- Step 1. Create the 3 login accounts in the Supabase dashboard:
--   Authentication → Users → "Add user" → "Create new user"
--   (tick "Auto Confirm User"), with these emails and a password of your choice:
--     tech.home@example.com    Home technician  (Baghdad: Karrada, Mansour)
--     tech.car@example.com     Car technician   (Baghdad: Karrada, Zayouna)
--     tech.all@example.com     Home + car       (Baghdad, Basra)
-- Step 2. Run this whole file in the SQL Editor. It is safe to run again.
--
-- It turns those users into verified technicians. Emails that don't exist yet are
-- skipped (see the "Messages" output). To remove the demo later:
--   delete from auth.users where email like 'tech.%@example.com';
-- =============================================================================

do $$
declare
  demo record;
  uid  uuid;
begin
  for demo in
    select * from (values
      ('tech.home@example.com', 'Ali Hassan (demo)',  '07701234501', array['home']::public.asset_type[],
       array['baghdad'], array['Karrada', 'Mansour'], 4.8),
      ('tech.car@example.com',  'Omar Kareem (demo)', '07701234502', array['car']::public.asset_type[],
       array['baghdad'], array['Karrada', 'Zayouna'], 4.6),
      ('tech.all@example.com',  'Zaid Salim (demo)',  '07701234503', array['home', 'car']::public.asset_type[],
       array['baghdad', 'basra'], array[]::text[], 4.2)
    ) as t(email, full_name, phone, specialties, cities, areas, rating)
  loop
    select id into uid from auth.users where email = demo.email;
    if uid is null then
      raise notice 'Skipped %: create this user in Authentication → Users first.', demo.email;
      continue;
    end if;

    -- The profile row is created by the sign-up trigger; make sure it exists anyway.
    insert into public.profiles (id, full_name) values (uid, demo.full_name)
    on conflict (id) do nothing;
    update public.profiles
    set role = 'technician', full_name = demo.full_name, phone = demo.phone, city = 'Baghdad'
    where id = uid;

    insert into public.technician_profiles
      (id, phone, bio, specialties, cities, areas, is_verified, is_active, rating_avg, rating_count)
    values
      (uid, demo.phone, 'Demo technician for testing Dawri.', demo.specialties, demo.cities, demo.areas,
       true, true, demo.rating, 12)
    on conflict (id) do update
    set phone = excluded.phone, specialties = excluded.specialties, cities = excluded.cities,
        areas = excluded.areas, is_verified = true, is_active = true,
        rating_avg = excluded.rating_avg, rating_count = excluded.rating_count;

    raise notice 'Ready: % (%)', demo.email, demo.full_name;
  end loop;
end;
$$;

-- Check: should list 3 rows
select p.full_name, u.email, tp.specialties, tp.cities, tp.areas, tp.is_verified
from public.technician_profiles tp
join public.profiles p on p.id = tp.id
join auth.users u on u.id = tp.id
order by u.email;
