// "Join as a technician": apply, one pending at a time, admin approves / rejects.
import { setup } from './harness.mjs';

console.log('--- technician applications ---');
const { q, as } = await setup();
const U = 'f0000000-0000-0000-0000-000000000001', G = 'f0000000-0000-0000-0000-000000000002';
const A = 'f0000000-0000-0000-0000-000000000003', V = 'f0000000-0000-0000-0000-000000000004';
await q('users (applicant, guest, admin, second applicant)', `
  insert into auth.users (id, email, raw_user_meta_data, is_anonymous) values
   ('${U}', 'u@x.com', '{"full_name":"Hadi"}', false), ('${G}', null, null, true),
   ('${A}', 'a@x.com', null, false), ('${V}', 'v@x.com', null, false);
  update public.profiles set role = 'admin' where id = '${A}';`);

const apply = (name = 'Hadi Ali', phone = '0770 111 2233', spec = '{home,car,home}', city = 'baghdad', areas = '{" Karrada ","karrada","Jadriya"}', years = 5) =>
  `select (public.apply_as_technician('${name}', '${phone}', '${spec}', '${city}', '${areas}', ${years}, '  AC and cars  ')).status;`;

await q('guest cannot apply → ACCOUNT_REQUIRED', as(G) + apply(), true);
await q('admin cannot apply → IS_ADMIN', as(A) + apply(), true);
await q('bad phone → INVALID_PHONE', as(U) + apply('Hadi', '12ab'), true);
await q('no specialty → INVALID_SPECIALTIES', as(U) + apply('Hadi', '07701112233', '{}'), true);
await q('bad city → INVALID_CITY', as(U) + apply('Hadi', '07701112233', '{home}', 'Baghdad'), true);
await q('apply → pending; specialties + areas tidied', as(U) + apply() + `
  select specialties, areas, experience from public.technician_applications;`);
await q('second pending → APPLICATION_PENDING', as(U) + apply(), true);
await q('applicant cannot write the table directly', as(U) + `update public.technician_applications set status = 'approved';`, true);
await q('applicant cannot approve themselves', as(U) + `select public.review_technician_application((select id from public.technician_applications limit 1), true, null);`, true);
await q('other users see nothing', as(V) + `select count(*) from public.technician_applications;`);
await q('admin sees it', as(A) + `select count(*) from public.technician_applications where status = 'pending';`);

const appOf = (u) => `(select id from public.technician_applications where user_id = '${u}' order by created_at desc limit 1)`;
await q('admin approves → role technician + verified profile, city as cities', as(A) + `
  select (public.review_technician_application(${appOf(U)}, true, 'Welcome')).status;
  select p.role, p.phone, tp.is_verified, tp.cities, tp.specialties from public.profiles p join public.technician_profiles tp on tp.id = p.id where p.id = '${U}';`);
await q('cannot review twice → APPLICATION_REVIEWED', as(A) + `select public.review_technician_application(${appOf(U)}, false, null);`, true);
await q('a technician cannot apply again → ALREADY_TECHNICIAN', as(U) + apply(), true);
await q('second applicant applies, admin rejects with a reason', as(V) + apply('Vian K', '07702223344', '{car}', 'erbil', '{}', 2) + as(A) + `
  select (public.review_technician_application(${appOf(V)}, false, 'Please add more experience')).admin_note;` + as(V) + `
  select p.role, a.status from public.profiles p join public.technician_applications a on a.user_id = p.id where p.id = '${V}';`);
await q('rejected applicant may apply again', as(V) + apply('Vian K', '07702223344', '{car}', 'erbil', '{}', 3));
