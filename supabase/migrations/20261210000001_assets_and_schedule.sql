-- =============================================================================
-- Dawri · Phase 2 · Assets, maintenance templates and the generated schedule
-- =============================================================================
-- What this creates:
--   1. Enums: asset_type, water_heater_type, task_trigger
--   2. assets + home_details + car_details (details are 1-to-1 with an asset)
--   3. maintenance_templates: the rules ("clean the AC before April", ...)
--   4. maintenance_tasks: one row per asset + template that "rolls forward":
--      last done date/km and next due date/km. Marking a task done moves both.
--   5. Helper owns_asset(), RLS policies and explicit grants
--   6. create_asset(): creates asset + details + tasks in ONE transaction
--   7. Seed: starter templates for Iraq's climate
--
-- Statuses (overdue / due soon / upcoming / done) are NOT stored. The app
-- calculates them from the dates, km and lead time, so they never go stale
-- (see src/features/maintenance/schedule.ts).
--
-- Run once in the Supabase SQL editor, after the three earlier migrations.
-- =============================================================================

-- 1. Enums -----------------------------------------------------------------------
create type public.asset_type as enum ('home', 'car');
create type public.water_heater_type as enum ('none', 'electric', 'gas', 'solar');
create type public.task_trigger as enum ('time', 'mileage', 'season');

-- 2. Assets ------------------------------------------------------------------------
create table public.assets (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  type       public.asset_type not null,
  name       text not null check (char_length(trim(name)) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- lets the detail tables check the asset's type with a foreign key (below)
  unique (id, type)
);
create index assets_owner_idx on public.assets (owner_id);

create trigger assets_set_updated_at
  before update on public.assets
  for each row execute function public.set_updated_at();

-- Home details. `asset_type` is always 'home' and is part of the foreign key, so a
-- home_details row can only ever point at a home asset (same idea for cars).
create table public.home_details (
  asset_id          uuid primary key,
  asset_type        public.asset_type not null default 'home' check (asset_type = 'home'),
  ac_split_units    int not null default 0 check (ac_split_units between 0 and 30),
  water_heater_type public.water_heater_type not null default 'electric',
  has_water_tank    boolean not null default true,
  has_ro_filter     boolean not null default false,
  foreign key (asset_id, asset_type) references public.assets (id, type) on delete cascade
);

create table public.car_details (
  asset_id            uuid primary key,
  asset_type          public.asset_type not null default 'car' check (asset_type = 'car'),
  make                text not null check (char_length(trim(make)) between 1 and 40),
  model               text not null check (char_length(trim(model)) between 1 and 40),
  year                int  not null check (year between 1980 and 2100),
  odometer_km         int  not null default 0 check (odometer_km between 0 and 3000000),
  odometer_updated_at timestamptz not null default now(),
  foreign key (asset_id, asset_type) references public.assets (id, type) on delete cascade
);

-- 3. Maintenance templates -------------------------------------------------------------
create table public.maintenance_templates (
  id                uuid primary key default gen_random_uuid(),
  code              text not null unique,
  asset_type        public.asset_type not null,
  title_ar          text not null,
  title_en          text not null,
  description_ar    text not null,   -- what it is
  description_en    text not null,
  why_ar            text not null,   -- why it matters
  why_en            text not null,
  trigger           public.task_trigger not null,
  interval_days     int check (interval_days > 0),      -- time; optional extra limit for mileage
  interval_km       int check (interval_km > 0),        -- mileage
  season_month      int check (season_month between 1 and 12), -- season: do it BEFORE this month
  active_from_month int check (active_from_month between 1 and 12), -- optional window for
  active_to_month   int check (active_to_month between 1 and 12),   -- time tasks (e.g. May–Sep)
  lead_days         int not null default 14 check (lead_days between 0 and 90),
  lead_km           int not null default 500 check (lead_km between 0 and 5000),
  cost_min_iqd      int not null default 0 check (cost_min_iqd >= 0),
  cost_max_iqd      int not null default 0,
  per_unit          boolean not null default false, -- cost × number of AC units
  condition_key     text check (condition_key in
                      ('has_ac', 'has_water_heater', 'has_gas_heater', 'has_water_tank', 'has_ro_filter')),
  ask_last_done     boolean not null default false, -- ask "when did you last do this?" on setup
  sort_order        int not null default 0,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (cost_max_iqd >= cost_min_iqd),
  check ((active_from_month is null) = (active_to_month is null)),
  -- exactly the fields that match the trigger
  check (
    (trigger = 'time'    and interval_days is not null and interval_km is null and season_month is null)
    or (trigger = 'mileage' and interval_km is not null and season_month is null and active_from_month is null)
    or (trigger = 'season'  and season_month is not null and interval_days is null and interval_km is null
                            and active_from_month is null)
  )
);

create trigger maintenance_templates_set_updated_at
  before update on public.maintenance_templates
  for each row execute function public.set_updated_at();

-- 4. Maintenance tasks (the generated schedule) ---------------------------------------------
create table public.maintenance_tasks (
  id             uuid primary key default gen_random_uuid(),
  asset_id       uuid not null references public.assets (id) on delete cascade,
  owner_id       uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  template_id    uuid not null references public.maintenance_templates (id) on delete cascade,
  last_done_date date,
  last_done_km   int check (last_done_km >= 0),
  next_due_date  date,
  next_due_km    int check (next_due_km >= 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (asset_id, template_id),
  check (next_due_date is not null or next_due_km is not null)
);
create index maintenance_tasks_owner_idx on public.maintenance_tasks (owner_id);
create index maintenance_tasks_template_idx on public.maintenance_tasks (template_id);

create trigger maintenance_tasks_set_updated_at
  before update on public.maintenance_tasks
  for each row execute function public.set_updated_at();

-- 5. Security -------------------------------------------------------------------------------
-- Does the signed-in user own this asset? `security definer` avoids RLS recursion.
create or replace function public.owns_asset(target_asset uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assets
    where id = target_asset and owner_id = (select auth.uid())
  );
$$;

alter table public.assets enable row level security;
alter table public.home_details enable row level security;
alter table public.car_details enable row level security;
alter table public.maintenance_templates enable row level security;
alter table public.maintenance_tasks enable row level security;

-- assets: the owner does everything; admins can read
create policy "assets: owners read own" on public.assets
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "assets: admins read all" on public.assets
  for select to authenticated using (public.is_admin());
create policy "assets: owners insert own" on public.assets
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "assets: owners update own" on public.assets
  for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "assets: owners delete own" on public.assets
  for delete to authenticated using (owner_id = (select auth.uid()));

-- home_details / car_details: whoever owns the asset; admins can read
create policy "home_details: owners read own" on public.home_details
  for select to authenticated using (public.owns_asset(asset_id));
create policy "home_details: admins read all" on public.home_details
  for select to authenticated using (public.is_admin());
create policy "home_details: owners insert own" on public.home_details
  for insert to authenticated with check (public.owns_asset(asset_id));
create policy "home_details: owners update own" on public.home_details
  for update to authenticated
  using (public.owns_asset(asset_id)) with check (public.owns_asset(asset_id));
create policy "home_details: owners delete own" on public.home_details
  for delete to authenticated using (public.owns_asset(asset_id));

create policy "car_details: owners read own" on public.car_details
  for select to authenticated using (public.owns_asset(asset_id));
create policy "car_details: admins read all" on public.car_details
  for select to authenticated using (public.is_admin());
create policy "car_details: owners insert own" on public.car_details
  for insert to authenticated with check (public.owns_asset(asset_id));
create policy "car_details: owners update own" on public.car_details
  for update to authenticated
  using (public.owns_asset(asset_id)) with check (public.owns_asset(asset_id));
create policy "car_details: owners delete own" on public.car_details
  for delete to authenticated using (public.owns_asset(asset_id));

-- maintenance_templates: everyone signed in reads active ones; admins manage all
create policy "maintenance_templates: users read active" on public.maintenance_templates
  for select to authenticated using (is_active);
create policy "maintenance_templates: admins read all" on public.maintenance_templates
  for select to authenticated using (public.is_admin());
create policy "maintenance_templates: admins insert" on public.maintenance_templates
  for insert to authenticated with check (public.is_admin());
create policy "maintenance_templates: admins update" on public.maintenance_templates
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "maintenance_templates: admins delete" on public.maintenance_templates
  for delete to authenticated using (public.is_admin());

-- maintenance_tasks: the owner (who must also own the asset); admins can read
create policy "maintenance_tasks: owners read own" on public.maintenance_tasks
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "maintenance_tasks: admins read all" on public.maintenance_tasks
  for select to authenticated using (public.is_admin());
create policy "maintenance_tasks: owners insert own" on public.maintenance_tasks
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.owns_asset(asset_id));
create policy "maintenance_tasks: owners update own" on public.maintenance_tasks
  for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "maintenance_tasks: owners delete own" on public.maintenance_tasks
  for delete to authenticated using (owner_id = (select auth.uid()));

-- Grants. This project does not grant table access automatically (see CLAUDE.md).
-- Column lists stop users from changing things that must not change
-- (owner, asset type, which asset a row belongs to).
grant select, delete on public.assets to authenticated;
grant insert (type, name) on public.assets to authenticated;
grant update (name) on public.assets to authenticated;

grant select, delete on public.home_details to authenticated;
grant insert (asset_id, ac_split_units, water_heater_type, has_water_tank, has_ro_filter)
  on public.home_details to authenticated;
grant update (ac_split_units, water_heater_type, has_water_tank, has_ro_filter)
  on public.home_details to authenticated;

grant select, delete on public.car_details to authenticated;
grant insert (asset_id, make, model, year, odometer_km) on public.car_details to authenticated;
grant update (make, model, year, odometer_km, odometer_updated_at)
  on public.car_details to authenticated;

grant select, insert, update, delete on public.maintenance_templates to authenticated;

grant select, delete on public.maintenance_tasks to authenticated;
grant insert (asset_id, template_id, last_done_date, last_done_km, next_due_date, next_due_km)
  on public.maintenance_tasks to authenticated;
grant update (last_done_date, last_done_km, next_due_date, next_due_km)
  on public.maintenance_tasks to authenticated;

grant execute on function public.owns_asset(uuid) to authenticated;
revoke execute on function public.owns_asset(uuid) from anon;

-- 6. create_asset(): asset + details + first tasks, all or nothing ----------------------------
-- `security invoker` (the default): it runs as the caller, so every RLS policy and
-- grant above still applies. The app calculates the tasks' due dates.
create or replace function public.create_asset(
  p_type public.asset_type,
  p_name text,
  p_details jsonb,
  p_tasks jsonb
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  new_id uuid;
begin
  insert into public.assets (type, name) values (p_type, trim(p_name))
  returning id into new_id;

  if p_type = 'home' then
    insert into public.home_details (asset_id, ac_split_units, water_heater_type, has_water_tank, has_ro_filter)
    values (
      new_id,
      coalesce((p_details ->> 'ac_split_units')::int, 0),
      coalesce((p_details ->> 'water_heater_type')::public.water_heater_type, 'electric'),
      coalesce((p_details ->> 'has_water_tank')::boolean, true),
      coalesce((p_details ->> 'has_ro_filter')::boolean, false)
    );
  else
    insert into public.car_details (asset_id, make, model, year, odometer_km)
    values (
      new_id,
      trim(p_details ->> 'make'),
      trim(p_details ->> 'model'),
      (p_details ->> 'year')::int,
      coalesce((p_details ->> 'odometer_km')::int, 0)
    );
  end if;

  insert into public.maintenance_tasks (asset_id, template_id, last_done_date, last_done_km, next_due_date, next_due_km)
  select new_id, t.template_id, t.last_done_date, t.last_done_km, t.next_due_date, t.next_due_km
  from jsonb_to_recordset(coalesce(p_tasks, '[]'::jsonb)) as t(
    template_id uuid, last_done_date date, last_done_km int, next_due_date date, next_due_km int
  );

  return new_id;
end;
$$;

revoke execute on function public.create_asset(public.asset_type, text, jsonb, jsonb) from public, anon;
grant execute on function public.create_asset(public.asset_type, text, jsonb, jsonb) to authenticated;

-- 7. Seed: starter templates for Iraq ------------------------------------------------------------
-- Iraq: very hot, dusty summers (May–September), mild winters with rain from November.
-- Costs are rough 2026 market ranges in IQD (whole dinars).
insert into public.maintenance_templates
  (code, asset_type, sort_order, trigger, interval_days, interval_km, season_month,
   active_from_month, active_to_month, lead_days, lead_km, cost_min_iqd, cost_max_iqd,
   per_unit, condition_key, ask_last_done,
   title_en, title_ar, description_en, description_ar, why_en, why_ar)
values
-- HOME ----------------------------------------------------------------------------------
('home_ac_deep_clean', 'home', 10, 'season', null, null, 4, null, null, 30, 500, 15000, 25000,
 true, 'has_ac', false,
 'Deep-clean AC split units', 'تنظيف عميق لمكيفات السبلت',
 'Wash the indoor coils and filters and clean the outdoor unit of every split AC before the heat arrives.',
 'غسل ملفات وفلاتر الوحدة الداخلية وتنظيف الوحدة الخارجية لكل مكيف سبلت قبل دخول الحر.',
 'Dust from the winter and spring storms clogs the coils. A clean AC cools faster, uses less electricity and is less likely to break down in July.',
 'غبار الشتاء والعواصف الربيعية يسدّ الملفات. المكيف النظيف يبرّد أسرع ويستهلك كهرباء أقل وتقل احتمالية عطله في تموز.'),

('home_ac_filter_monthly', 'home', 20, 'time', 30, null, null, 5, 9, 5, 500, 0, 5000,
 false, 'has_ac', false,
 'Clean AC filters', 'تنظيف فلاتر المكيفات',
 'Take out the indoor unit filters, rinse them with water, let them dry and put them back. Takes a few minutes per unit.',
 'أخرج فلاتر الوحدة الداخلية، اغسلها بالماء، اتركها تجف ثم أعدها. يستغرق دقائق لكل وحدة.',
 'In summer the AC runs all day and the filters fill with dust within weeks, which cuts cooling and strains the compressor.',
 'في الصيف يعمل المكيف طوال اليوم وتمتلئ الفلاتر بالغبار خلال أسابيع، فيضعف التبريد ويُجهد الكمبروسر.'),

('home_water_heater_service', 'home', 30, 'season', null, null, 11, null, null, 30, 500, 25000, 50000,
 false, 'has_water_heater', false,
 'Service the water heater', 'صيانة سخان الماء',
 'Drain the sediment, check the heating element, thermostat and safety valve before winter.',
 'تصريف الترسبات وفحص عنصر التسخين والثرموستات وصمام الأمان قبل الشتاء.',
 'Hard water leaves scale that burns out the element and wastes power. The safety valve protects against dangerous pressure.',
 'الماء العسر يترك ترسبات تحرق عنصر التسخين وتهدر الكهرباء. وصمام الأمان يحمي من الضغط الخطير.'),

('home_gas_heater_check', 'home', 35, 'season', null, null, 11, null, null, 30, 500, 10000, 25000,
 false, 'has_gas_heater', false,
 'Check gas heater connections', 'فحص توصيلات سخان الغاز',
 'Check the gas hose, regulator and connections for leaks and cracks.',
 'فحص خرطوم الغاز والمنظّم والتوصيلات للتأكد من عدم وجود تسريب أو تشققات.',
 'A small gas leak is a fire and poisoning risk. Hoses dry out and crack in the summer heat.',
 'تسرب الغاز البسيط خطر حريق واختناق. والخراطيم تجف وتتشقق بسبب حرارة الصيف.'),

('home_water_tank_clean', 'home', 40, 'time', 180, null, null, null, null, 14, 500, 25000, 50000,
 false, 'has_water_tank', true,
 'Clean and disinfect the water tank', 'تنظيف وتعقيم خزان الماء',
 'Empty the roof tank, scrub out the mud and algae, disinfect it and check the lid and float valve.',
 'تفريغ خزان السطح وإزالة الطين والطحالب وتعقيمه وفحص الغطاء والعوامة.',
 'Mains water carries silt that settles in the tank. Algae and bacteria grow fast in the heat.',
 'ماء الإسالة يحمل طميًا يترسب في الخزان، والطحالب والبكتيريا تنمو بسرعة مع الحر.'),

('home_ro_cartridges', 'home', 50, 'time', 120, null, null, null, null, 14, 500, 15000, 35000,
 false, 'has_ro_filter', true,
 'Replace RO filter cartridges', 'تبديل شمعات فلتر RO',
 'Replace the sediment and carbon pre-filter cartridges of the drinking-water (RO) filter.',
 'تبديل شمعات الترسيب والكربون الأولية في فلتر ماء الشرب (RO).',
 'Clogged cartridges let impurities through and damage the expensive RO membrane.',
 'الشمعات المسدودة تسمح بمرور الشوائب وتتلف غشاء الـRO الغالي.'),

('home_roof_waterproofing', 'home', 60, 'season', null, null, 11, null, null, 45, 500, 0, 25000,
 false, null, false,
 'Check roof waterproofing', 'فحص عزل السطح',
 'Look for cracks in the roof insulation, clear the drains and fix gaps before the rains.',
 'ابحث عن تشققات في عزل السطح ونظّف المرازيب وعالج الفتحات قبل الأمطار.',
 'Summer heat cracks the insulation. Fixing it early is much cheaper than repairing water damage in winter.',
 'حرارة الصيف تشقق العزل، وإصلاحه مبكرًا أرخص بكثير من معالجة أضرار تسرب الماء في الشتاء.'),

('home_electrical_panel', 'home', 70, 'time', 365, null, null, null, null, 30, 500, 15000, 30000,
 false, null, true,
 'Check the electrical panel', 'فحص لوحة الكهرباء',
 'Have an electrician tighten connections, test breakers and look for burnt wires.',
 'فحص كهربائي لشد التوصيلات واختبار القواطع والبحث عن أسلاك محترقة.',
 'Heavy summer loads and switching between national grid and generator loosen connections and cause fires.',
 'الأحمال الصيفية العالية والتبديل بين الوطنية والمولدة يُرخيان التوصيلات ويسببان الحرائق.'),

-- CAR -------------------------------------------------------------------------------------
('car_oil_change', 'car', 110, 'mileage', 180, 5000, null, null, null, 14, 500, 25000, 45000,
 false, null, true,
 'Engine oil and oil filter', 'تبديل دهن المحرك والفلتر',
 'Change the engine oil and oil filter, every 5,000 km or 6 months, whichever comes first.',
 'تبديل دهن المحرك وفلتر الدهن كل 5,000 كم أو 6 أشهر، أيهما أسبق.',
 'Heat and dust break oil down quickly. Old oil wears the engine and can cause overheating.',
 'الحرارة والغبار يُتلفان الدهن بسرعة، والدهن القديم يستهلك المحرك وقد يسبب ارتفاع الحرارة.'),

('car_air_cabin_filters', 'car', 120, 'mileage', null, 15000, null, null, null, 14, 1000, 15000, 35000,
 false, null, true,
 'Air filter and cabin filter', 'فلتر الهواء وفلتر المكيف',
 'Replace the engine air filter and the cabin (AC) filter.',
 'تبديل فلتر هواء المحرك وفلتر هواء المقصورة (المكيف).',
 'Dusty roads clog filters fast: the engine loses power and uses more fuel, and the AC blows weak, dusty air.',
 'الطرق المتربة تسد الفلاتر بسرعة، فيضعف المحرك ويزيد استهلاك الوقود ويضعف هواء المكيف ويصبح مغبرًا.'),

('car_ac_check', 'car', 130, 'season', null, null, 5, null, null, 30, 500, 20000, 60000,
 false, null, false,
 'Car AC check', 'فحص مكيف السيارة',
 'Check the AC gas, compressor, belt and condenser before summer.',
 'فحص غاز المكيف والكمبروسر والسير والرديتر الأمامي قبل الصيف.',
 'At 50°C a weak AC is unbearable, and a small leak found early is cheaper than a new compressor.',
 'في حرارة 50 درجة يصبح المكيف الضعيف لا يُحتمل، واكتشاف التسريب البسيط مبكرًا أرخص من تبديل الكمبروسر.'),

('car_cooling_system', 'car', 140, 'season', null, null, 5, null, null, 30, 500, 15000, 40000,
 false, null, false,
 'Cooling system and radiator', 'منظومة التبريد والرديتر',
 'Check the coolant level and condition, hoses, radiator and fan; flush if needed.',
 'فحص مستوى ونوعية سائل التبريد والصوندات والرديتر والمروحة، وغسل المنظومة عند الحاجة.',
 'Overheating is the most common summer breakdown in Iraq and can ruin the engine.',
 'ارتفاع الحرارة أكثر أعطال الصيف شيوعًا في العراق وقد يُتلف المحرك.'),

('car_battery_check', 'car', 150, 'season', null, null, 6, null, null, 30, 500, 0, 10000,
 false, null, false,
 'Battery check', 'فحص البطارية',
 'Test the battery voltage and charging system and clean the terminals.',
 'فحص فولتية البطارية ومنظومة الشحن وتنظيف الأقطاب.',
 'Extreme heat kills batteries faster than cold. A test is quick and avoids being stranded.',
 'الحرارة الشديدة تُتلف البطارية أسرع من البرد، والفحص سريع ويجنّبك التوقف في الطريق.'),

('car_brakes_tires', 'car', 160, 'mileage', null, 10000, null, null, null, 14, 1000, 10000, 30000,
 false, null, true,
 'Brakes and tyres', 'الفرامل والإطارات',
 'Inspect brake pads and discs, rotate the tyres and check pressure and tread.',
 'فحص فحمات وأقراص الفرامل وتدوير الإطارات وفحص الضغط والنقشة.',
 'Hot asphalt wears tyres quickly and raises blow-out risk. Worn brakes are a safety risk.',
 'الإسفلت الحار يستهلك الإطارات بسرعة ويزيد خطر انفجارها، والفرامل المستهلكة خطر على السلامة.');
