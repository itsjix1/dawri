# Dawri | دوري — Project Plan

> Your preventive maintenance partner · شريك الصيانة الوقائية

Preventive maintenance for homes and cars. Users register their assets, the app
generates a maintenance schedule automatically, reminds them before things break,
and lets them book a trusted technician at a fixed, pre-announced price.

- **Stack:** Expo SDK 58 · TypeScript · Expo Router · Supabase (Auth + Postgres + RLS)
  · i18next + expo-localization (Arabic/English, full RTL) · expo-notifications
- **Currency:** Iraqi Dinar (IQD), stored as whole integers (no decimals).
- **Climate:** seasonal tasks follow Iraq's climate (hot summers from May to
  September, mild winters).

---

## 1. Roles

| Role         | Can do                                                                               |
| ------------ | ------------------------------------------------------------------------------------ |
| `customer`   | Manage own assets, schedule, reminders, history, bookings, ratings                    |
| `technician` | See bookings assigned to them, accept or reject them, move status to `on_the_way` → `done` |
| `admin`      | Manage the service catalog, prices, maintenance templates, technicians; assign bookings |

Everyone signs up as a `customer`. Only an admin can change someone's role,
which the database enforces. Users cannot promote themselves.

### 1.1 Guest mode (optional sign-in)

The app opens straight to Home. With no session it silently calls Supabase
`signInAnonymously()`, so a guest is a real auth user (`is_anonymous = true`, role
`customer`, no email or name). Every RLS rule (`owner_id = auth.uid()`) works the same.

- **Guests can:** add/edit/delete assets, see the schedule, mark tasks done, change settings.
- **Later features that need a real identity** (booking a technician, rating) ask the
  guest to create an account at that moment. In the database, add a *restrictive*
  policy with `not public.is_guest()` on those tables (see migration 20261211000001).
- **Upgrading keeps the data.** "Create account" adds an identity to the *same* user:
  Google → `linkIdentity()`; email → `updateUser({ email })`, confirm the link, then
  `updateUser({ password })`. Afterwards `sync_profile_from_account()` fills an empty
  name/photo. If the email or Google account already belongs to another user
  (`email_exists` / `identity_already_exists`), we explain it and change nothing:
  accounts cannot be merged.
- **Limits:** guest data lives only on that phone's session. Signing out, uninstalling the
  app or clearing its data loses it (the app warns before signing out or switching to
  another account). Guests cannot sign in on a second phone. Supabase limits new guest
  sessions to 30 per hour per IP, and never deletes old guests: clean them up with the
  SQL at the end of migration 20261211000001.
- **Dashboard settings:** Authentication → Sign In / Providers → "Allow anonymous
  sign-ins" ON and "Allow manual linking" ON. Before release, add CAPTCHA
  (Turnstile) to anonymous sign-ins to stop abuse.

---

## 2. Database schema (all phases)

The diagram shows how the tables relate. `1 ─< N` means "one row here has many there".

```
auth.users 1─1 profiles 1─< assets 1─1 home_details
                   │          │   1─1 car_details
                   │          │   1─< odometer_readings
                   │          │   1─< maintenance_tasks >─1 maintenance_templates >─1 services
                   │          │   1─< maintenance_logs
                   │          └───< bookings >─1 services
                   │                   │ 1─< booking_status_history
                   │                   │ 1─1 ratings
                   └─1 technician_profiles 1─< technician_services >─1 services
```

### 2.1 Enums

| Enum                  | Values                                                                       |
| --------------------- | ---------------------------------------------------------------------------- |
| `user_role`           | `customer`, `technician`, `admin`                                            |
| `app_language`        | `ar`, `en`                                                                   |
| `asset_type`          | `home`, `car`                                                                |
| `water_heater_type`   | `none`, `electric`, `gas`, `solar`                                           |
| `task_trigger`        | `time`, `mileage`, `season`                                                  |
| `booking_status`      | `pending`, `assigned`, `accepted`, `rejected`, `on_the_way`, `done`, `cancelled` |

### 2.2 Tables

Every table has `id uuid primary key default gen_random_uuid()` (unless noted) and
`created_at timestamptz default now()`.

#### `profiles` — Phase 1
One row per user. It is created automatically by a trigger on `auth.users`.

| Column               | Type           | Notes                                     |
| -------------------- | -------------- | ----------------------------------------- |
| `id`                 | uuid PK        | = `auth.users.id`, cascade delete         |
| `full_name`          | text           |                                           |
| `phone`              | text           | optional                                  |
| `city`               | text           | optional (e.g. Baghdad, Erbil, Basra)     |
| `role`               | `user_role`    | default `customer`; only admins can change |
| `preferred_language` | `app_language` | default `ar`                              |
| `reminder_days_before` | int          | default 7 (Phase 3)                       |
| `avatar_url`         | text           | Google picture, set by trigger (https only) |
| `updated_at`         | timestamptz    | auto-updated by trigger                   |

#### `assets` — Phase 2
| Column       | Type         | Notes                              |
| ------------ | ------------ | ---------------------------------- |
| `owner_id`   | uuid FK → profiles | default `auth.uid()`, cascade delete |
| `type`       | `asset_type` | cannot be changed after creation   |
| `name`       | text         | e.g. "My house", "Corolla" (1–60 chars) |

Deleting an asset deletes its details and tasks (cascade). Created together with its
details and first tasks by `create_asset()` (one transaction).

#### `home_details` — Phase 2 (1-to-1 with a `home` asset)
| Column              | Type                | Notes             |
| ------------------- | ------------------- | ----------------- |
| `asset_id`          | uuid PK             | FK (`asset_id`, `asset_type`) → assets, so it can only point at a home |
| `ac_split_units`    | int                 | 0–30              |
| `water_heater_type` | `water_heater_type` | `none`, `electric` (default), `gas`, `solar` |
| `has_water_tank`    | boolean             | default true      |
| `has_ro_filter`     | boolean             | drinking-water RO filter |

#### `car_details` — Phase 2 (1-to-1 with a `car` asset)
| Column                | Type        | Notes                                   |
| --------------------- | ----------- | --------------------------------------- |
| `asset_id`            | uuid PK     | FK (`asset_id`, `asset_type`) → assets, cars only |
| `make`, `model`       | text        |                                         |
| `year`                | int         | 1980 to next year (app), 1980–2100 (db) |
| `odometer_km`         | int         | current reading, ≥ 0                    |
| `odometer_updated_at` | timestamptz |                                         |

#### Odometer — Phase 3
Kept simple: the current reading lives on `car_details.odometer_km` (no history table).
The quick "Update odometer" screen (also opened by the monthly reminder) raises it;
mileage tasks recalculate straight away because statuses are computed from it.

#### `services` — Phase 4 (fixed-price service catalog) ✅
| Column             | Type         | Notes                                              |
| ------------------ | ------------ | -------------------------------------------------- |
| `code`             | text unique  | e.g. `ac_deep_clean`                               |
| `asset_type`       | `asset_type` |                                                    |
| `title_*`, `description_*` | text | AR/EN                                            |
| `price_iqd`        | int          | fixed, announced price                             |
| `per_unit`         | boolean      | price per AC unit (× units at booking time)        |
| `duration_minutes`, `sort_order`, `is_active` | |                                  |

`service_templates (service_id, template_id)` links a service to the maintenance tasks it
covers, so "Book a technician" on a task shows the matching services first.
Seeded: AC deep clean (per unit), water tank cleaning, water heater service, RO cartridges,
oil change, car AC & cooling check.

#### `maintenance_templates` — Phase 2
The rules that generate the schedule. Admins manage them (later); a starter set is seeded.

| Column            | Type           | Notes                                                   |
| ----------------- | -------------- | ------------------------------------------------------- |
| `code`            | text unique    | e.g. `home_ac_deep_clean`                               |
| `asset_type`      | `asset_type`   |                                                         |
| `title_*`, `description_*`, `why_*` | text | AR/EN: what it is and why it matters        |
| `trigger`         | `task_trigger` | `time`, `mileage` or `season`                         |
| `interval_days`   | int            | `time`; on a `mileage` template = "or every N days, whichever comes first" |
| `interval_km`     | int            | `mileage`                                               |
| `season_month`    | int 1–12       | `season`: done **before** this month (due the last day of the previous month) |
| `active_from_month`, `active_to_month` | int | optional window for `time` tasks (e.g. May–Sep) |
| `lead_days`, `lead_km` | int     | how early it becomes "due soon"                         |
| `cost_min_iqd`, `cost_max_iqd` | int | estimated cost range                               |
| `per_unit`        | boolean        | cost × number of AC units                               |
| `condition_key`   | text           | only for assets where true: `has_ac`, `has_water_heater`, `has_gas_heater`, `has_water_tank`, `has_ro_filter` |
| `ask_last_done`   | boolean        | setup asks "when did you last do this?"                 |
| `sort_order`, `is_active` |      |                                                         |

A check constraint requires exactly the fields that match `trigger`.

**Starter templates (Iraq):**

| Asset | Task                               | Rule                                   |
| ----- | ---------------------------------- | -------------------------------------- |
| Home  | Deep-clean AC split units          | season: before **April** (per unit)    |
| Home  | Clean AC filters                   | every 30 days, **May–September** only  |
| Home  | Service water heater               | season: before **November**            |
| Home  | Check gas heater connections       | season: before **November** (gas only) |
| Home  | Clean & disinfect water tank       | every 180 days                         |
| Home  | Replace RO filter cartridges       | every 120 days (if RO filter)          |
| Home  | Check roof waterproofing           | season: before **November**            |
| Home  | Check electrical panel             | every 365 days                         |
| Car   | Engine oil + oil filter            | every 5,000 km **or** 180 days         |
| Car   | Air filter + cabin filter          | every 15,000 km                        |
| Car   | Car AC check                       | season: before **May**                 |
| Car   | Cooling system / radiator          | season: before **May**                 |
| Car   | Battery check                      | season: before **June**                |
| Car   | Brakes and tyres                   | every 10,000 km                        |

#### `maintenance_tasks` — Phase 2 (the generated schedule)
One row per asset + template that **rolls forward**: marking it done stores the
last-done date/km and the next due date/km. (Full history arrives in Phase 3.)

| Column              | Type          | Notes                                         |
| ------------------- | ------------- | --------------------------------------------- |
| `asset_id`          | uuid FK → assets | cascade                                    |
| `owner_id`          | uuid FK → profiles | denormalised to keep RLS simple          |
| `template_id`       | uuid FK → maintenance_templates | unique per asset            |
| `last_done_date`, `last_done_km` | date, int | null = unknown              |
| `next_due_date`, `next_due_km`   | date, int | at least one is set         |

"Overdue", "due soon", "upcoming" and "done" are **computed** in the app
(`src/features/maintenance/schedule.ts`, unit-tested) from the due date/km, the
template's lead time and the car's odometer. They are not stored, so they never go stale.
The app also calculates the due dates (same module) when an asset is created or a
task is marked done.

#### `maintenance_logs` — Phase 3 (history & cost) ✅
| Column         | Type        | Notes                                                  |
| -------------- | ----------- | ------------------------------------------------------ |
| `asset_id`, `owner_id` | uuid |                                                     |
| `task_id`, `template_id` | uuid | null = unplanned repair (then `title` is required) |
| `booking_id`   | uuid        | set when a technician finished the job (Phase 4)       |
| `title`        | text        | unplanned repairs only                                 |
| `performed_at` | date        | not in the future                                      |
| `odometer_km`  | int         | cars                                                   |
| `cost_iqd`     | int         | optional                                               |
| `performed_by` | enum        | `self`, `technician`, `workshop`                       |
| `notes`        | text        |                                                        |
| `applied_to_task`, `prev_*` | | rollback data: the task's values before this record |

Users can only **read** logs directly. Writes go through `add_maintenance_log()`,
`update_maintenance_log()` and `delete_maintenance_log()`: a record moves its task forward
only if it is the newest one, and deleting the newest restores the task exactly.
Spending (this year, last year, by month) is calculated in the app
(`src/features/history/spending.ts`, unit-tested) instead of a database view.

#### `technician_profiles` — Phase 4 ✅
`id` (= profile), `phone`, `bio`, `specialties asset_type[]`, `cities text[]` (city codes,
e.g. `baghdad`), `areas text[]` (preferred districts), `is_verified`, `is_active`,
`rating_avg`, `rating_count`. (Replaces the planned `technician_services` table: a
specialty of `home` or `car` is enough for now.)

#### `bookings` — Phase 4 ✅
Customer, asset, optional task, service, technician, `price_iqd` (**snapshot**),
`scheduled_date` + `time_slot` (morning / afternoon / evening), `city`, `area`,
`address`, `phone`, `notes`, `status`, `completed_at`. Display snapshots
(`asset_label`, `customer_name`, `technician_name`, `technician_phone`) let each side see
the other's name without reading their private profile.

**Status flow** (enforced by `set_booking_status()` in the database):
```
pending ─auto/admin→ assigned ─tech→ accepted ─tech→ on_the_way ─tech→ done
assigned ─tech rejects (reject_booking)→ next technician, or back to pending
pending / assigned ─customer→ cancelled        any open status ─admin→ cancelled
```
- `create_booking()`: no guests, owner's asset, matching active service, no second open
  booking for the same task, date from tomorrow to +30 days. Then **auto-assignment**:
  active + verified technician with the right specialty and city who hasn't rejected it;
  same district first, then fewest open jobs, then best rating.
- **done** saves a `maintenance_logs` row (price, `performed_by = technician`) and moves the
  task forward with `next_due_after_completion()`, a SQL copy of the app's schedule maths
  (checked against the TypeScript version on 2,000 random cases).

#### `booking_events` — Phase 4 ✅
The timeline: `event` (created, assigned, rejected, accepted, on_the_way, done, cancelled),
`actor_id`, `actor_role`, `note`, `created_at`. `bookings` and `booking_events` are in the
`supabase_realtime` publication for live updates (RLS still applies).

Demo technicians: create 3 users in the dashboard, then run
`supabase/seed/demo_technicians.sql`.

#### `ratings` — Phase 5 ✅
`booking_id` (unique), `customer_id`, `technician_id`, `stars` 1–5, `comment` (≤ 500).
Written only by `rate_booking()` (the booking's customer, status `done`, once), which
recalculates `technician_profiles.rating_avg` / `rating_count`. Customers can read the
rating summary of technicians they booked.

### 2.3 Row Level Security (RLS)

RLS is turned on for **every** table. The rules use these helper functions
(`security definer`, `stable`):

- `auth.uid()`: the logged-in user's id (built into Supabase).
- `public.is_admin()`: true if the caller's profile role is `admin`.
- `public.owns_asset(asset_id)`: true if the caller owns that asset.
- `public.is_guest()`: true if the caller is an anonymous (guest) user. Use it in
  restrictive policies for account-only features (§1.1).

| Table                    | SELECT                                                                | INSERT                         | UPDATE                                    | DELETE           |
| ------------------------ | --------------------------------------------------------------------- | ------------------------------ | ----------------------------------------- | ---------------- |
| `profiles`               | own row; admin all (booking names come from snapshots on `bookings`) | trigger only                   | own row (**not** `role`: column privileges); admin all | none (cascade from auth) |
| `assets`                 | owner; admin                                                          | owner (`owner_id = auth.uid()`) | owner                                     | owner            |
| `home_details` / `car_details` | `owns_asset(asset_id)`; admin; assigned technician (read-only) | `owns_asset`                   | `owns_asset`                              | `owns_asset`     |
| `odometer_readings`      | `owns_asset`                                                          | `owns_asset`                   | none                                      | `owns_asset`     |
| `maintenance_templates`  | any authenticated user                                                | admin                          | admin                                     | admin            |
| `maintenance_tasks`      | `owner_id = auth.uid()`; admin                                        | owner                          | owner                                     | owner            |
| `maintenance_logs`       | `owner_id = auth.uid()`; admin                                        | functions only                 | functions only                            | functions only   |
| `services`               | any authenticated user (active only); admin all                       | admin                          | admin                                     | admin            |
| `technician_profiles`    | self; admin; customers of their bookings (rating)                    | admin (or seed script)         | admin                                     | admin            |
| `bookings`               | customer own; assigned technician; admin                              | `create_booking()` only        | `set_booking_status()`, `reject_booking()`, `assign_booking()` only | none |
| `booking_events`         | anyone who can see the booking                                        | functions only                 | none                                      | none             |
| `ratings`                | customer own; rated technician; admin                                  | `rate_booking()` only        | none                                      | none             |

---

## 3. App structure

```
src/
  app/                     # Expo Router: every file is a screen
    _layout.tsx            # providers + auth guard (Stack.Protected)
    (auth)/                # sign-in, sign-up (only when logged out)
    (app)/                 # everything behind login
      (tabs)/              # home, [assets, schedule, bookings], settings
  components/              # reusable UI (Screen, Button, TextField, AppText…)
  features/<feature>/      # feature logic: api.ts, hooks, types
  i18n/                    # i18next setup + locales/ar.json, en.json
  lib/                     # supabase client, storage, helpers
  providers/               # AuthProvider, LanguageProvider
  theme/                   # colors, spacing, typography, useTheme
supabase/migrations/       # SQL, applied in filename order
```

---

## 4. Phases

### Phase 1: Foundation ✅ (current)
- Expo + TypeScript + Expo Router project; remove the template demo screens
- Theme: brand colours, light/dark, spacing, typography, reusable components
  (restyled before Phase 2: deep indigo `#312C51`, cards `#48426D`, sand `#F0C38E`,
  coral `#F1AA9B`; soft rounded cards, pill buttons, dark by default)
- i18n: Arabic + English, device language detection, saved choice, **instant RTL
  switch that also works in Expo Go** (root `direction` style + Expo Router `LocaleProvider`)
- Supabase client with persisted session (expo-sqlite `localStorage`)
- Email/password sign-up, sign-in, sign-out; auth-guarded navigation
- Continue with Google (Supabase OAuth + PKCE in an in-app browser); setup steps in
  [docs/google-sign-in-setup.md](docs/google-sign-in-setup.md)
- `profiles` table + auto-create trigger + role + RLS (migration `0001`)
- Settings: language switch, profile (name, phone, city), shows role, sign out
- Home tab adapts its welcome text to the role

### Phase 2: Assets & auto-generated schedule
- Migrations: `assets`, `home_details`, `car_details`, `maintenance_templates`
  (+ seed of Iraqi starter templates), `maintenance_tasks`, `generate_schedule()`
- Screens: assets list, add/edit Home, add/edit Car, asset detail with its schedule
- Schedule tab: all tasks grouped as Overdue / Due soon / Upcoming
- Mark a task done or skipped, which creates the next occurrence

### Phase 3: Reminders, odometer, history ✅
- `maintenance_logs` + functions; "Mark as done" records date, km, cost, who did it, notes
- Asset history, add / edit / delete records (deleting the newest rolls the task back)
- Spending card per asset (this year, last year, monthly bars); "Spent this year" on Home
- Local reminders (expo-notifications): due date − lead days and on the due day at
  10:00 Baghdad time; monthly "Update your odometer" per car; rescheduled after every
  change; tap opens the task / odometer screen. Permission asked after the first asset.
  Settings: Reminders switch + "Send test notification"
- Quick odometer screen

### Phase 4: Services, booking, technicians ✅
- Migration `20261213000001_bookings.sql`: services, technician_profiles, bookings,
  booking_events, status rules, auto-assignment, Realtime, 6 seeded services
- Customer: "Book a technician" on a task → service (fixed price) → day + time → address →
  confirm; guests create an account first. Bookings tab and booking detail with a live
  timeline; cancel before acceptance
- Technician (role `technician`): Jobs tab, accept / reject, on the way, done

### Phase 5: Ratings, admin, onboarding, polish, release prep ✅
- Google sign-in fix: the stuck browser was the Expo Go redirect URL (IP + port change)
  missing from Supabase's Redirect URLs → allow `exp://**` and `dawri://**`; callback
  parsing is pure and tested; cancel, timeout and `identity_already_exists` handled
- `ratings` (one per finished booking, `rate_booking()`), technician average in the database
- Admin tab: bookings (assign / reassign / cancel with a reason), technicians (add by
  email, verify, specialties, cities, areas, active), services and prices, templates
- First-launch onboarding (language + 3 slides), then Home as a guest
- `delete_my_account()`, privacy policy, terms, About, crash screen with Restart
- Pull-to-refresh, quiet dev logging, spacing tokens, template leftovers removed
- README, `eas.json` (`preview` → APK), RELEASE_CHECKLIST.md, `npm run test:db`
