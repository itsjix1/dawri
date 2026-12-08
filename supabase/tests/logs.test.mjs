// Maintenance history: add / edit / delete records and how they move the task.
import { setup } from './harness.mjs';

console.log('--- maintenance logs ---');
const { q, as } = await setup();
const A = '11111111-1111-1111-1111-111111111111', B = '22222222-2222-2222-2222-222222222222';
await q('users', `insert into auth.users (id) values ('${A}'), ('${B}');`);
await q('A car + oil task (last done 2026-01-01 @100000, due 2026-07-01 / 105000)', as(A) + `
  select public.create_asset('car','Car','{"make":"T","model":"C","year":2018,"odometer_km":110000}',
    (select jsonb_agg(jsonb_build_object('template_id', id, 'last_done_date','2026-01-01','last_done_km',100000,'next_due_date','2026-07-01','next_due_km',105000)) from public.maintenance_templates where code='car_oil_change'));`);
const ids = `(select id from public.assets limit 1) , (select id from public.maintenance_tasks limit 1)`;
await q('log 1: done 2026-11-01 @112000 → task moves', as(A) + `
  select public.add_maintenance_log(${ids}, null, '2026-11-01', 112000, 35000, 'workshop', 'ok', '2027-05-01', 117000);
  select last_done_date, last_done_km, next_due_date, next_due_km from public.maintenance_tasks;`);
await q('odometer raised to 112000', as(A) + `select odometer_km from public.car_details;`);
await q('log 2: done 2026-12-01 @114000', as(A) + `
  select public.add_maintenance_log(${ids}, null, '2026-12-01', 114000, 30000, 'self', null, '2027-06-01', 119000);
  select last_done_date, next_due_km from public.maintenance_tasks;`);
await q('backdated log 2026-06-01 does NOT move task', as(A) + `
  select public.add_maintenance_log(${ids}, null, '2026-06-01', 108000, 20000, 'self', null, '2026-12-01', 113000);
  select last_done_date, next_due_km, (select count(*) from public.maintenance_logs) n from public.maintenance_tasks;`);
await q('unplanned repair (title only)', as(A) + `select public.add_maintenance_log((select id from public.assets limit 1), null, 'New tyres', '2026-10-10', null, 120000, 'workshop', null, null, null) is not null;`);
await q('unplanned without title rejected', as(A) + `select public.add_maintenance_log((select id from public.assets limit 1), null, ' ', '2026-10-10', null, 1, 'self', null, null, null);`, true);
await q('future date rejected', as(A) + `select public.add_maintenance_log(${ids}, null, '2099-01-01', null, 1, 'self', null, '2099-02-01', null);`, true);
await q('edit latest log date → task follows', as(A) + `
  select public.update_maintenance_log((select id from public.maintenance_logs where performed_at='2026-12-01'), null, '2026-12-02', 114500, 31000, 'self', 'edited', '2027-06-02', 119500);
  select last_done_date, last_done_km, next_due_km from public.maintenance_tasks;`);
await q('delete latest → rolls back to log 1 state', as(A) + `
  select public.delete_maintenance_log((select id from public.maintenance_logs where performed_at='2026-12-02'));
  select last_done_date, last_done_km, next_due_date, next_due_km from public.maintenance_tasks;`);
await q('delete log 1 → rolls back to the original', as(A) + `
  select public.delete_maintenance_log((select id from public.maintenance_logs where performed_at='2026-11-01'));
  select last_done_date, last_done_km, next_due_date, next_due_km from public.maintenance_tasks;`);
await q('delete backdated (not applied) leaves task alone', as(A) + `
  select public.delete_maintenance_log((select id from public.maintenance_logs where performed_at='2026-06-01'));
  select last_done_date, (select count(*) from public.maintenance_logs) n from public.maintenance_tasks;`);
console.log('--- blocked ---');
await q('B sees none of A logs', as(B) + `select count(*) from public.maintenance_logs;`);
await q('B cannot add log to A asset', as(B) + `select public.add_maintenance_log((select '00000000-0000-0000-0000-000000000000'::uuid), null, 'x', '2026-01-01', null, 1, 'self', null, null, null);`, true);
await q('B cannot delete A log', as(B) + `select public.delete_maintenance_log((select id from public.maintenance_logs limit 1));`, true);
await q('direct insert blocked', as(A) + `insert into public.maintenance_logs (asset_id, title, performed_at) select id, 'x', '2026-01-01' from public.assets;`, true);
await q('direct update of prev_* blocked', as(A) + `update public.maintenance_logs set applied_to_task = true;`, true);
await q('internal fn not callable', as(A) + `select public._insert_log_and_apply(null,null,null,null,null,null,null,null,null,null,null);`, true);
