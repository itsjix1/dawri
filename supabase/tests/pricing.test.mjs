// Fixed vs estimated services, technician quotes and customer approval.
import fs from 'node:fs';

import { ROOT, setup } from './harness.mjs';

console.log('--- pricing & quotes ---');
const { q, as } = await setup();
const C = 'a1000000-0000-0000-0000-000000000001', A = 'a1000000-0000-0000-0000-000000000002';
const TH = 'a1000000-0000-0000-0000-000000000003', TA = 'a1000000-0000-0000-0000-000000000004';
await q('users + demo technicians', `
  insert into auth.users (id, email, raw_user_meta_data, is_anonymous) values
   ('${C}', 'c@x.com', '{"full_name":"Sara"}', false), ('${A}', 'boss@x.com', null, false),
   ('${TH}', 'tech.home@example.com', null, false), ('${TA}', 'tech.all@example.com', null, false);
  update public.profiles set role = 'admin' where id = '${A}';
  ${fs.readFileSync(ROOT + '/supabase/seed/demo_technicians.sql', 'utf8')}`);
await q('estimated demo services exist', `select code, pricing_type, price_iqd, price_max_iqd from public.services where pricing_type = 'estimated' order by code;`);
await q('range check: max below min refused', as(A) + `
  update public.services set price_max_iqd = 1000 where code = 'ac_repair';`, true);
await q('range check: fixed with a max refused', as(A) + `
  update public.services set price_max_iqd = 90000 where code = 'ac_deep_clean';`, true);
await q('customer home with 2 AC units', as(C) + `
  select public.create_asset('home','Home','{"ac_split_units":2,"water_heater_type":"none","has_water_tank":false,"has_ro_filter":false}', '[]'::jsonb);`);
const home = `(select id from public.assets where type='home')`;
const svc = (c) => `(select id from public.services where code='${c}')`;
const book = (code, area) => `select public.create_booking(${home}, null, ${svc(code)}, public._baghdad_today() + 2, 'morning', 'baghdad', '${area}', 'Street 52, house 10', '07701234567', null);`;
await q('fixed booking → final price known (2 × 15000)', as(C) + book('ac_deep_clean', 'Karrada') + `
  select pricing_type, price_iqd, price_max_iqd, final_price_iqd, quote_status from public.bookings where area = 'Karrada';`);
await q('estimated booking → range snapshot, no final price yet', as(C) + book('ac_repair', 'Mansour') + `
  select pricing_type, price_iqd, price_max_iqd, final_price_iqd, technician_id = '${TH}' as ali from public.bookings where area = 'Mansour';`);
const est = `(select id from public.bookings where area = 'Mansour')`, fixed = `(select id from public.bookings where area = 'Karrada')`;
await q('quote before accepting → refused', as(TH) + `select public.send_quote(${est}, 60000, null);`, true);
await q('tech accepts + on the way', as(TH) + `select public.set_booking_status(${est}, 'accepted'); select (public.set_booking_status(${est}, 'on_the_way')).status;`);
await q('done without approved quote → QUOTE_REQUIRED', as(TH) + `select public.set_booking_status(${est}, 'done');`, true);
await q('quote on a fixed job → FIXED_PRICE', as(TH) + `select public.set_booking_status(${fixed}, 'accepted'); select public.send_quote(${fixed}, 60000, null);`, true);
await q('quote too small → INVALID_QUOTE', as(TH) + `select public.send_quote(${est}, 10, null);`, true);
await q('customer cannot send a quote', as(C) + `select public.send_quote(${est}, 60000, null);`, true);
await q('tech sends 60000, then corrects to 65000', as(TH) + `
  select public.send_quote(${est}, 60000, 'Capacitor'); select (public.send_quote(${est}, 65000, 'Capacitor + gas')).quote_status;`);
await q('tech cannot approve own quote', as(TH) + `select public.respond_to_quote(${est}, true, null);`, true);
await q('customer approves → final price 65000', as(C) + `select (public.respond_to_quote(${est}, true, null)).final_price_iqd;`);
await q('quote locked after approval', as(TH) + `select public.send_quote(${est}, 90000, null);`, true);
await q('done → history uses the approved price', as(TH) + `select public.set_booking_status(${est}, 'done');` + as(C) + `
  select cost_iqd from public.maintenance_logs where booking_id = ${est};`);
await q('timeline has quoted ×2 + quote_approved', as(C) + `
  select string_agg(event::text, ' > ' order by created_at) from public.booking_events where booking_id = ${est};`);
await q('second estimated job: customer rejects → cancelled', as(C) + book('ac_repair', 'Jadriya') + as(TA) + `
  select public.set_booking_status((select id from public.bookings where area = 'Jadriya'), 'accepted');
  select public.send_quote((select id from public.bookings where area = 'Jadriya'), 140000, null);` + as(C) + `
  select (public.respond_to_quote((select id from public.bookings where area = 'Jadriya'), false, 'Too expensive')).status;`);
await q('third job: reassigning clears an unapproved quote', as(C) + book('ac_repair', 'Adhamiya') + as(TA) + `
  select public.set_booking_status((select id from public.bookings where area = 'Adhamiya'), 'accepted');
  select public.send_quote((select id from public.bookings where area = 'Adhamiya'), 50000, null);` + as(A) + `
  select (public.assign_booking((select id from public.bookings where area = 'Adhamiya'), '${TH}', 'Closer')).quote_status;`);
