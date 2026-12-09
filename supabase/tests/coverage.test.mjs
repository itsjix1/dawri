// Areas without technicians: availability check, NOT_AVAILABLE, "Notify me" requests.
import fs from 'node:fs';

import { ROOT, setup } from './harness.mjs';

console.log('--- coverage & notify me ---');
const { q, as } = await setup();
const C = 'b1000000-0000-0000-0000-000000000001', D = 'b1000000-0000-0000-0000-000000000002';
const A = 'b1000000-0000-0000-0000-000000000003', G = 'b1000000-0000-0000-0000-000000000004';
const TH = 'b1000000-0000-0000-0000-000000000005';
await q('users + home technician (Baghdad)', `
  insert into auth.users (id, email, raw_user_meta_data, is_anonymous) values
   ('${C}', 'c@x.com', '{"full_name":"Sara"}', false), ('${D}', 'd@x.com', '{"full_name":"Dana"}', false),
   ('${A}', 'boss@x.com', null, false), ('${G}', null, null, true), ('${TH}', 'tech.home@example.com', null, false);
  update public.profiles set role = 'admin' where id = '${A}';
  update public.profiles set phone = '07709998877' where id = '${C}';
  ${fs.readFileSync(ROOT + '/supabase/seed/demo_technicians.sql', 'utf8')}`);
await q('Baghdad homes covered; cars and Basra not', as(C) + `
  select public.is_service_available('home', 'baghdad') home_bgd, public.is_service_available('car', 'baghdad') car_bgd,
         public.is_service_available('home', 'Basra ') home_basra;`);
await q('inactive technician does not count', `reset role; update public.technician_profiles set is_active = false where id = '${TH}';` + as(C) + `
  select public.is_service_available('home', 'baghdad');` + `reset role; update public.technician_profiles set is_active = true where id = '${TH}';`);
await q('home in Basra', as(C) + `
  select public.create_asset('home','Home','{"ac_split_units":1,"water_heater_type":"none","has_water_tank":false,"has_ro_filter":false}', '[]'::jsonb);`);
const home = `(select id from public.assets where owner_id = '${C}')`;
await q('booking in Basra → NOT_AVAILABLE', as(C) + `
  select public.create_booking(${home}, null, (select id from public.services where code = 'ac_deep_clean'), public._baghdad_today() + 2, 'morning', 'basra', 'Ashar', 'Street 9, house 1', '07701234567', null);`, true);
await q('booking in Baghdad still works', as(C) + `
  select public.create_booking(${home}, null, (select id from public.services where code = 'ac_deep_clean'), public._baghdad_today() + 2, 'morning', 'baghdad', 'Karrada', 'Street 9, house 1', '07701234567', null) is not null ok;`);
await q('guest cannot ask → ACCOUNT_REQUIRED', as(G) + `select public.request_area_notification('home', 'basra', 'Ashar', null);`, true);
await q('bad city → INVALID_CITY', as(C) + `select public.request_area_notification('home', 'Basra!', null, null);`, true);
await q('notify me (Basra, home)', as(C) + `select (public.request_area_notification('home', 'basra', 'Ashar', null)).status;`);
await q('asking again updates, no duplicate', as(C) + `
  select public.request_area_notification('home', 'basra', 'Jazaer', (select id from public.services where code = 'ac_deep_clean'));
  select count(*) n, min(area) area, bool_and(service_id is not null) has_service from public.area_requests;`);
await q('second person, same city', as(D) + `select (public.request_area_notification('home', 'basra', null, null)).area;`);
await q('users only see their own', as(D) + `select count(*) from public.area_requests;`);
await q('direct insert blocked', as(D) + `insert into public.area_requests (user_id, asset_type, city) values ('${D}', 'car', 'basra');`, true);
await q('admin sees both with names and phones', as(A) + `
  select r.city, p.full_name, p.phone from public.area_requests r join public.profiles p on p.id = r.user_id order by p.full_name;`);
await q('customer cannot mark handled', as(C) + `select public.admin_handle_area_requests('home', 'basra');`, true);
await q('admin marks Basra/home handled → 2', as(A) + `select public.admin_handle_area_requests('home', 'basra');`);
await q('after handling, a new request can be made', as(C) + `select (public.request_area_notification('home', 'basra', null, null)).status;
  select count(*) from public.area_requests where user_id = '${C}';`);
