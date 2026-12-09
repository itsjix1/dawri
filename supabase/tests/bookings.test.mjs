// Bookings, auto-assignment, status rules, ratings, admin tools and account deletion.
import fs from 'node:fs';

import { ROOT, setup } from './harness.mjs';

console.log('--- bookings ---');
const { q, as } = await setup();
const root = ROOT;
const C = 'c0000000-0000-0000-0000-000000000001', G = 'c0000000-0000-0000-0000-000000000002', X = 'c0000000-0000-0000-0000-000000000003';
const TH = 'd0000000-0000-0000-0000-000000000001', TC = 'd0000000-0000-0000-0000-000000000002', TA = 'd0000000-0000-0000-0000-000000000003';
await q('users (customer, guest, stranger, 3 techs)', `
  insert into auth.users (id, email, raw_user_meta_data, is_anonymous) values
   ('${C}', 'c@x.com', '{"full_name":"Customer Sara"}', false), ('${G}', null, null, true), ('${X}', 'x@x.com', null, false),
   ('${TH}', 'tech.home@example.com', null, false), ('${TC}', 'tech.car@example.com', null, false), ('${TA}', 'tech.all@example.com', null, false);`);
await q('demo technicians seed', fs.readFileSync(root + '/supabase/seed/demo_technicians.sql', 'utf8'));
await q('publication has bookings', `select tablename from pg_publication_tables where pubname='supabase_realtime' order by 1;`);
await q('6 services, 9 links', `select (select count(*) from public.services) s, (select count(*) from public.service_templates) l;`);
await q('customer: home (3 AC) + car with tasks', as(C) + `
  select public.create_asset('home','Home','{"ac_split_units":3,"water_heater_type":"gas","has_water_tank":true,"has_ro_filter":false}',
    (select jsonb_agg(jsonb_build_object('template_id', id, 'next_due_date','2027-03-31')) from public.maintenance_templates where code in ('home_ac_deep_clean','home_water_tank_clean')));
  select public.create_asset('car','Car','{"make":"Toyota","model":"Corolla","year":2018,"odometer_km":120000}',
    (select jsonb_agg(jsonb_build_object('template_id', id, 'last_done_date','2026-06-01','last_done_km',115000,'next_due_date','2026-12-01','next_due_km',120000)) from public.maintenance_templates where code='car_oil_change'));`);
const home = `(select id from public.assets where type='home')`, car = `(select id from public.assets where type='car')`;
const acTask = `(select t.id from public.maintenance_tasks t join public.maintenance_templates m on m.id=t.template_id where m.code='home_ac_deep_clean')`;
const oilTask = `(select t.id from public.maintenance_tasks t join public.maintenance_templates m on m.id=t.template_id where m.code='car_oil_change')`;
const svc = (c) => `(select id from public.services where code='${c}')`;
const d = `public._baghdad_today() + 2`;
await q('book AC clean in Karrada → home tech in same area, price 3×15000', as(C) + `
  select public.create_booking(${home}, ${acTask}, ${svc('ac_deep_clean')}, ${d}, 'morning', 'baghdad', 'karrada', 'Street 52, house 10', '0770 123 4567', null);
  select status, technician_name, price_iqd, asset_label, customer_name from public.bookings;`);
await q('same task again → ALREADY_BOOKED', as(C) + `select public.create_booking(${home}, ${acTask}, ${svc('ac_deep_clean')}, ${d}, 'morning', 'baghdad', 'karrada', 'Street 52, house 10', '07701234567', null);`, true);
await q('car service on a home → SERVICE_UNAVAILABLE', as(C) + `select public.create_booking(${home}, null, ${svc('car_oil_change')}, ${d}, 'morning', 'baghdad', 'karrada', 'Street 52, house 10', '07701234567', null);`, true);
await q('today → INVALID_DATE', as(C) + `select public.create_booking(${car}, null, ${svc('car_oil_change')}, public._baghdad_today(), 'morning', 'baghdad', 'karrada', 'Street 52, house 10', '07701234567', null);`, true);
await q('guest → ACCOUNT_REQUIRED', as(G) + `select public.create_booking(gen_random_uuid(), null, ${svc('car_oil_change')}, ${d}, 'morning', 'baghdad', 'x', 'Street 52, house 10', '07701234567', null);`, true);
await q('book oil change in Zayouna → car tech', as(C) + `
  select public.create_booking(${car}, ${oilTask}, ${svc('car_oil_change')}, ${d}, 'evening', 'baghdad', 'Zayouna', 'Street 1, house 2', '07701234567', 'Gate is blue');
  select asset_label, technician_name, status from public.bookings where asset_type='car';`);
await q('Basra car booking → only tech.all covers Basra', as(C) + `
  select public.create_booking(${car}, null, ${svc('car_ac_check')}, ${d}, 'afternoon', 'basra', 'Ashar', 'Street 9, house 1', '07701234567', null);
  select technician_name from public.bookings where city='basra';`);
await q('Erbil → nobody works there: NOT_AVAILABLE', as(C) + `
  select public.create_booking(${car}, null, ${svc('car_ac_check')}, ${d}, 'afternoon', 'erbil', 'Ankawa', 'Street 9, house 1', '07701234567', null);`, true);
// A booking left pending (e.g. every technician declined), made directly for the next checks.
await q('pending Erbil booking (fixture)', `reset role;
  insert into public.bookings (customer_id, asset_id, service_id, asset_type, price_iqd, final_price_iqd, asset_label, scheduled_date, time_slot, city, area, address, phone)
  select '${C}', ${car}, ${svc('car_ac_check')}, 'car', 30000, 30000, 'Toyota Corolla 2018', ${d}, 'afternoon', 'erbil', 'Ankawa', 'Street 9, house 1', '07701234567';
  select status, technician_id from public.bookings where city='erbil';`);
console.log('--- visibility ---');
await q('customer sees 4 bookings', as(C) + `select count(*) from public.bookings;`);
await q('home tech sees only the AC job', as(TH) + `select count(*), min(asset_label) from public.bookings;`);
await q('stranger sees nothing', as(X) + `select count(*) from public.bookings;`);
await q('direct update blocked', as(C) + `update public.bookings set status='done';`, true);
const acB = `(select id from public.bookings where service_id=${svc('ac_deep_clean')})`;
const oilB = `(select id from public.bookings where task_id is not null and asset_type='car')`;
console.log('--- status rules ---');
await q('customer cannot accept', as(C) + `select public.set_booking_status(${acB}, 'accepted');`, true);
await q('tech cannot skip to done', as(TH) + `select (public.set_booking_status(${acB}, 'done')).status;`, true);
await q('other tech cannot touch it', as(TC) + `select public.set_booking_status(${acB}, 'accepted');`, true);
await q('home tech rejects → goes to tech.all (also home), not back to him', as(TH) + `select (public.reject_booking(${acB}, 'busy')).technician_name;`);
await q('home tech no longer sees it', as(TH) + `select count(*) from public.bookings;`);
await q('tech.all accepts', as(TA) + `select (public.set_booking_status(${acB}, 'accepted')).status;`);
await q('customer cannot cancel after accepted', as(C) + `select public.set_booking_status(${acB}, 'cancelled');`, true);
await q('on the way → done', as(TA) + `select (public.set_booking_status(${acB}, 'on_the_way')).status; select (public.set_booking_status(${acB}, 'done')).status;`);
await q('done → task moved (season → next year) + log with price, by technician', as(C) + `
  select t.last_done_date = public._baghdad_today() as done_today, t.next_due_date, l.cost_iqd, l.performed_by, l.booking_id is not null as linked
  from public.maintenance_tasks t join public.maintenance_logs l on l.task_id = t.id where t.id = ${acTask};`);
await q('timeline events', as(C) + `select string_agg(event::text || ':' || actor_role, ' > ' order by created_at) from public.booking_events where booking_id = ${acB};`);
await q('done is final', as(TA) + `select public.set_booking_status(${acB}, 'on_the_way');`, true);
await q('oil: accept/on_the_way/done → km-based next due from odometer', as(TC) + `
  select public.set_booking_status(${oilB}, 'accepted'); select public.set_booking_status(${oilB}, 'on_the_way'); select public.set_booking_status(${oilB}, 'done');` + as(C) + `
  select last_done_km, next_due_km, next_due_date - last_done_date as days from public.maintenance_tasks where id = ${oilTask};`);
await q('customer cancels pending Erbil booking', as(C) + `select (public.set_booking_status((select id from public.bookings where city='erbil'), 'cancelled')).status;`);
await q('cancelled cannot be cancelled again', as(C) + `select public.set_booking_status((select id from public.bookings where city='erbil'), 'cancelled');`, true);
await q('non-task booking done → log with service title in customer language (ar)', as(TA) + `
  select public.set_booking_status((select id from public.bookings where city='basra'), 'accepted');
  select public.set_booking_status((select id from public.bookings where city='basra'), 'on_the_way');
  select public.set_booking_status((select id from public.bookings where city='basra'), 'done');` + as(C) + `
  select title, cost_iqd from public.maintenance_logs where task_id is null;`);
await q('admin-only assign blocked for customer', as(C) + `select public.assign_booking(${acB}, '${TH}');`, true);
await q('internal fns not callable', as(C) + `select public._auto_assign_booking(${acB});`, true);
await q('tech cannot read customer profile', as(TA) + `select count(*) from public.profiles where id='${C}';`);
await q('events hidden from stranger', as(X) + `select count(*) from public.booking_events;`);
console.log('--- ratings ---');
await q('rate an open booking → NOT_RATEABLE', as(C) + `select public.rate_booking((select id from public.bookings where city='erbil'), 5, null);`, true);
await q('technician cannot rate', as(TA) + `select public.rate_booking(${acB}, 5, null);`, true);
await q('stars 6 → INVALID_RATING', as(C) + `select public.rate_booking(${acB}, 6, null);`, true);
await q('customer rates AC job 5★', as(C) + `select (public.rate_booking(${acB}, 5, '  Great work  ')).comment;`);
await q('second time → ALREADY_RATED', as(C) + `select public.rate_booking(${acB}, 1, null);`, true);
await q('rate Basra job 2★ → Zaid avg (5+2)/2 = 3.5', as(C) + `select public.rate_booking((select id from public.bookings where city='basra'), 2, null);
  select tp.rating_avg, tp.rating_count from public.bookings b join public.technician_profiles tp on tp.id = b.technician_id where b.id = ${acB};`);
await q('tech sees ratings about him + own avg', as(TA) + `select count(*) n, (select rating_avg from public.technician_profiles where id='${TA}') avg from public.ratings;`);
await q('other tech sees none', as(TC) + `select count(*) from public.ratings;`);
await q('customer cannot read unrelated tech profile (Ali, rejected earlier → no booking)', as(C) + `select count(*) from public.technician_profiles where id='${TH}';`);
await q('direct insert blocked', as(C) + `insert into public.ratings (booking_id, customer_id, technician_id, stars) values (${acB}, '${C}', '${TA}', 5);`, true);
console.log('--- admin ---');
const A = 'e0000000-0000-0000-0000-000000000001', N = 'e0000000-0000-0000-0000-000000000002';
await q('admin + new user', `reset role; insert into auth.users (id, email, raw_user_meta_data, is_anonymous) values ('${A}', 'boss@x.com', '{"full_name":"Boss"}', false), ('${N}', 'new.tech@x.com', '{"full_name":"New Tech"}', false);
  update public.profiles set role = 'admin' where id = '${A}';`);
await q('customer cannot add technician', as(C) + `select public.admin_add_technician('new.tech@x.com');`, true);
await q('unknown email → USER_NOT_FOUND', as(A) + `select public.admin_add_technician('nobody@x.com');`, true);
await q('guest email not found either', as(A) + `select public.admin_add_technician('');`, true);
await q('add new.tech (unverified)', as(A) + `select public.admin_add_technician(' NEW.tech@x.com ') is not null ok;
  select p.role, tp.is_verified from public.profiles p join public.technician_profiles tp on tp.id = p.id where p.id = '${N}';`);
await q('new booking in Mansour (Baghdad, home) → Ali (home, area match)', as(C) + `
  select public.create_booking(${home}, null, ${svc('water_tank_clean')}, ${d}, 'morning', 'baghdad', 'Mansour', 'Street 7, house 3', '07701234567', null);
  select technician_name, status from public.bookings where area='Mansour';`);
const mB = `(select id from public.bookings where area='Mansour')`;
await q('bad city code rejected', as(A) + `select public.admin_update_technician('${TH}', 'Ali Hassan', '07701234501', '{home}', '{Baghdad}', '{}', true, true);`, true);
await q('deactivate Ali → his assigned job goes to Zaid; areas tidied', as(A) + `
  select public.admin_update_technician('${TH}', 'Ali H.', '0770 111 2222', '{home}', '{baghdad}', '{" Karrada ","Karrada","x",""}', true, false);
  select technician_name from public.bookings where id = ${mB};
  select areas, is_active from public.technician_profiles where id = '${TH}';`);
await q('admin reassigns to new tech (unverified but active is allowed for manual) with reason', as(A) + `
  select (public.assign_booking(${mB}, '${N}', 'Closer to the customer')).technician_name;
  select note from public.booking_events where booking_id = ${mB} order by created_at desc limit 1;`);
await q('new tech accepts, admin reassigns accepted job back to Zaid', as(N) + `select public.set_booking_status(${mB}, 'accepted');` + as(A) + `select (public.assign_booking(${mB}, '${TA}', 'Sick')).status;`);
await q('cannot assign to inactive Ali', as(A) + `select public.assign_booking(${mB}, '${TH}', null);`, true);
await q('admin cancels with reason', as(A) + `select (public.set_booking_status(${mB}, 'cancelled', 'Customer phoned to cancel')).status;
  select note, actor_role from public.booking_events where booking_id = ${mB} and event = 'cancelled';`);
await q('admin edits a service price + disables it; customers no longer see it', as(A) + `
  update public.services set price_iqd = 40000, is_active = false where code = 'water_tank_clean';` + as(C) + `select count(*) from public.services where code = 'water_tank_clean';` + as(A) + `select count(*) from public.services where code = 'water_tank_clean';`);
await q('customer cannot edit a service', as(C) + `update public.services set price_iqd = 1000 where code = 'car_oil_change' returning id;`);
await q('admin edits template interval; invalid combo rejected', as(A) + `update public.maintenance_templates set interval_days = 200 where code = 'home_ro_cartridges' returning interval_days;`);
await q('template check constraint', as(A) + `update public.maintenance_templates set interval_km = 5000 where code = 'home_ro_cartridges';`, true);
await q('remove new tech → customer again', as(A) + `select public.admin_remove_technician('${N}'); select role from public.profiles where id = '${N}';`);
await q('admin sees all bookings', as(A) + `select count(*) from public.bookings;`);
console.log('--- delete account ---');
await q('before: Zaid has ratings from customer', `reset role; select rating_count from public.technician_profiles where id='${TA}';`);
await q('Omar gets an accepted job (new oil booking in Baghdad)', as(C) + `
  select public.create_booking(${car}, null, ${svc('car_oil_change')}, ${d}, 'morning', 'baghdad', 'Zayouna', 'Street 1, house 2', '07701234567', null);` + as(TC) + `
  select public.set_booking_status((select id from public.bookings where technician_id='${TC}' and status='assigned'), 'accepted');`);
await q('Omar deletes his account → job goes to Zaid', as(TC) + `select public.delete_my_account();` + `reset role;
  select (select count(*) from auth.users where id='${TC}') users, (select count(*) from public.profiles where id='${TC}') profiles,
    (select technician_name from public.bookings where area='Zayouna' and status='assigned' order by created_at desc limit 1) job_now;`);
await q('stranger cannot delete others (only self)', as(X) + `select public.delete_my_account();` + `reset role; select count(*) from auth.users where id='${C}';`);
await q('customer deletes account → all data gone, Zaid rating recomputed', as(C) + `select public.delete_my_account();` + `reset role;
  select (select count(*) from public.assets where owner_id='${C}') assets, (select count(*) from public.maintenance_tasks where owner_id='${C}') tasks,
    (select count(*) from public.maintenance_logs where owner_id='${C}') logs, (select count(*) from public.bookings where customer_id='${C}') bookings,
    (select count(*) from public.ratings) ratings, (select rating_count from public.technician_profiles where id='${TA}') zaid_count,
    (select rating_avg from public.technician_profiles where id='${TA}') zaid_avg;`);
await q('anon cannot call it', `set role anon; select public.delete_my_account();`, true);
