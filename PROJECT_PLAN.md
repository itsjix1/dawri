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
| `fuel_type`           | `petrol`, `diesel`, `hybrid`, `electric`, `lpg`                              |
| `task_trigger`        | `time`, `mileage`, `season`                                                  |
| `task_status`         | `pending`, `completed`, `skipped`                                            |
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
| `owner_id`   | uuid FK → profiles | cascade delete               |
| `type`       | `asset_type` |                                    |
| `name`       | text         | e.g. "My house", "Corolla"         |
| `archived_at`| timestamptz  | soft delete                        |

#### `home_details` — Phase 2 (1-to-1 with a `home` asset)
| Column              | Type                | Notes             |
| ------------------- | ------------------- | ----------------- |
| `asset_id`          | uuid PK FK → assets | cascade           |
| `ac_split_units`    | int                 | default 0, ≥ 0    |
| `water_heater_type` | `water_heater_type` | default `electric`|
| `water_tank_count`  | int                 | default 1, ≥ 0    |
| `has_generator`     | boolean             | private generator |
| `area`              | text                | neighbourhood/address for bookings |

#### `car_details` — Phase 2 (1-to-1 with a `car` asset)
| Column                | Type        | Notes                                   |
| --------------------- | ----------- | --------------------------------------- |
| `asset_id`            | uuid PK FK → assets | cascade                         |
| `make`, `model`       | text        |                                         |
| `year`                | int         | 1980 to next year                       |
| `fuel_type`           | `fuel_type` | default `petrol`                        |
| `odometer_km`         | int         | current reading, ≥ 0                    |
| `odometer_updated_at` | timestamptz |                                         |

#### `odometer_readings` — Phase 3
History of odometer updates. A trigger copies the latest reading into
`car_details.odometer_km` and recalculates mileage-based tasks.

| Column        | Type   | Notes             |
| ------------- | ------ | ----------------- |
| `asset_id`    | uuid FK → assets | cascade |
| `km`          | int    | must be ≥ the previous reading |
| `recorded_at` | timestamptz | default now() |

#### `services` — Phase 4 (fixed-price service catalog)
| Column             | Type         | Notes                            |
| ------------------ | ------------ | -------------------------------- |
| `code`             | text unique  | e.g. `ac_split_cleaning`         |
| `name_ar`, `name_en` | text       |                                  |
| `description_ar`, `description_en` | text |                          |
| `asset_type`       | `asset_type` |                                  |
| `price_iqd`        | int          | fixed, pre-announced price, > 0  |
| `duration_minutes` | int          |                                  |
| `is_active`        | boolean      | default true                     |

#### `maintenance_templates` — Phase 2
These are the rules that generate the schedule. Admins manage them; the app seeds a starter set.

| Column            | Type           | Notes                                                   |
| ----------------- | -------------- | ------------------------------------------------------- |
| `code`            | text unique    | e.g. `home_ac_clean_spring`                              |
| `asset_type`      | `asset_type`   |                                                         |
| `name_ar`, `name_en` | text        |                                                         |
| `description_ar`, `description_en` | text |                                                   |
| `trigger`         | `task_trigger` |                                                         |
| `interval_days`   | int            | for `time` (e.g. 180)                                   |
| `interval_km`     | int            | for `mileage` (e.g. 5000)                               |
| `season_month`    | int 1–12       | for `season`: month the task must be done **before**    |
| `lead_days`       | int            | how early it becomes "due" (default 14)                 |
| `condition_key`   | text           | only generate if true: `has_ac`, `has_water_heater`, `has_water_tank`, `has_generator`, `is_gas_heater` |
| `per_unit`        | boolean        | price/quantity multiplied by AC units, etc.             |
| `service_id`      | uuid FK → services | null; the service to book for this task             |
| `is_active`       | boolean        |                                                         |

The check constraint requires exactly the field that matches `trigger` to be set.

**Starter templates (Iraq):**

| Asset | Task                               | Trigger                  |
| ----- | ---------------------------------- | ------------------------ |
| Home  | Clean AC split units               | season: before **April** |
| Home  | Clean AC split units (mid-summer)  | season: before **July**  |
| Home  | Check AC gas / refill              | season: before **May**   |
| Home  | Service water heater               | season: before **November** |
| Home  | Clean & disinfect water tank       | time: every 180 days     |
| Home  | Check gas heater connections       | season: before **November** (gas heaters only) |
| Home  | Generator oil change               | time: every 90 days (if generator) |
| Car   | Engine oil + filter                | mileage: every 5,000 km  |
| Car   | Air filter                         | mileage: every 10,000 km |
| Car   | Check cooling system / coolant     | season: before **May**   |
| Car   | Check AC system                    | season: before **May**   |
| Car   | Check battery                      | season: before **June** (heat kills batteries) |
| Car   | Tyre rotation & pressure           | mileage: every 10,000 km |
| Car   | Brake pads inspection              | mileage: every 20,000 km |
| Car   | Annual inspection                  | time: every 365 days     |

#### `maintenance_tasks` — Phase 2 (the generated schedule)
Each row is one upcoming occurrence of a template for an asset. Completing a task
logs it and creates the next occurrence.

| Column              | Type          | Notes                                         |
| ------------------- | ------------- | --------------------------------------------- |
| `asset_id`          | uuid FK → assets | cascade                                    |
| `owner_id`          | uuid FK → profiles | denormalised to keep RLS simple          |
| `template_id`       | uuid FK → maintenance_templates | null for custom tasks       |
| `title`             | text          | for custom tasks                              |
| `due_date`          | date          | for `time` / `season`                         |
| `due_km`            | int           | for `mileage`                                 |
| `status`            | `task_status` | default `pending`                             |
| `completed_at`      | timestamptz   |                                               |

"Overdue", "due soon" and "upcoming" are **computed** in the app or a view
(`maintenance_tasks_view`) from `due_date`, `due_km`, `lead_days` and the car's
current odometer. They are not stored, so they never go stale.

Auto-generation happens in a Postgres function, `generate_schedule(asset_id)`.
An `after insert` trigger on `home_details`/`car_details` calls it, and it runs
again when the details change.

#### `maintenance_logs` — Phase 3 (history & cost)
| Column         | Type        | Notes                                     |
| -------------- | ----------- | ----------------------------------------- |
| `asset_id`     | uuid FK → assets | cascade                              |
| `owner_id`     | uuid FK → profiles |                                     |
| `task_id`      | uuid FK → maintenance_tasks | nullable                   |
| `booking_id`   | uuid FK → bookings | nullable (Phase 4)                 |
| `title`        | text        |                                           |
| `performed_at` | date        |                                           |
| `odometer_km`  | int         | cars only                                 |
| `cost_iqd`     | int         | ≥ 0                                       |
| `performed_by` | text        | `self`, `dawri_technician`, `other`      |
| `notes`        | text        |                                           |

Yearly spending summary: a view, `asset_yearly_spending`
(`asset_id, year, total_iqd, count`), grouping `maintenance_logs` by
`extract(year from performed_at)`.

#### `technician_profiles` — Phase 4
| Column         | Type        | Notes                               |
| -------------- | ----------- | ----------------------------------- |
| `id`           | uuid PK FK → profiles |                           |
| `bio`          | text        |                                     |
| `cities`       | text[]      | cities they cover                   |
| `is_verified`  | boolean     | set by admin                        |
| `is_active`    | boolean     |                                     |
| `rating_avg`   | numeric(2,1)| maintained by trigger on `ratings`  |
| `rating_count` | int         |                                     |

#### `technician_services` — Phase 4 (many-to-many)
`technician_id` FK → technician_profiles, `service_id` FK → services, PK (both).

#### `bookings` — Phase 4
| Column          | Type             | Notes                                       |
| --------------- | ---------------- | ------------------------------------------- |
| `customer_id`   | uuid FK → profiles |                                           |
| `technician_id` | uuid FK → technician_profiles | null until assigned            |
| `service_id`    | uuid FK → services |                                           |
| `asset_id`      | uuid FK → assets |                                             |
| `task_id`       | uuid FK → maintenance_tasks | nullable (one-tap booking from a due task) |
| `price_iqd`     | int              | **snapshot** of the service price at booking time |
| `scheduled_for` | timestamptz      |                                             |
| `address`       | text             |                                             |
| `notes`         | text             |                                             |
| `status`        | `booking_status` | default `pending`                           |
| `completed_at`  | timestamptz      |                                             |

**Status flow:**
```
pending ──admin assigns──> assigned ──tech──> accepted ──tech──> on_the_way ──tech──> done
                              └──tech──> rejected (admin can reassign → assigned)
pending / assigned / accepted ──customer──> cancelled
```
Status changes go **only** through the `set_booking_status(booking_id, new_status)`
function (`security definer`). It checks who is calling and whether the
transition is allowed, then writes to `booking_status_history`. When the status
becomes `done`, it also completes the linked task and creates a `maintenance_logs` row.

#### `booking_status_history` — Phase 4
`booking_id` FK, `status booking_status`, `changed_by` FK → profiles, `created_at`.

#### `ratings` — Phase 5
| Column          | Type   | Notes                                       |
| --------------- | ------ | ------------------------------------------- |
| `booking_id`    | uuid FK → bookings, **unique** | one rating per booking |
| `customer_id`   | uuid FK → profiles |                                 |
| `technician_id` | uuid FK → technician_profiles |                      |
| `stars`         | int 1–5 |                                            |
| `comment`       | text   |                                             |

### 2.3 Row Level Security (RLS)

RLS is turned on for **every** table. The rules use these helper functions
(`security definer`, `stable`):

- `auth.uid()`: the logged-in user's id (built into Supabase).
- `public.is_admin()`: true if the caller's profile role is `admin`.
- `public.owns_asset(asset_id)`: true if the caller owns that asset.

| Table                    | SELECT                                                                | INSERT                         | UPDATE                                    | DELETE           |
| ------------------------ | --------------------------------------------------------------------- | ------------------------------ | ----------------------------------------- | ---------------- |
| `profiles`               | own row; admin all; technician ↔ customer names on shared bookings   | trigger only                   | own row (**not** `role`: column privileges); admin all | none (cascade from auth) |
| `assets`                 | owner; admin                                                          | owner (`owner_id = auth.uid()`) | owner                                     | owner            |
| `home_details` / `car_details` | `owns_asset(asset_id)`; admin; assigned technician (read-only) | `owns_asset`                   | `owns_asset`                              | `owns_asset`     |
| `odometer_readings`      | `owns_asset`                                                          | `owns_asset`                   | none                                      | `owns_asset`     |
| `maintenance_templates`  | any authenticated user                                                | admin                          | admin                                     | admin            |
| `maintenance_tasks`      | `owner_id = auth.uid()`; admin                                        | owner                          | owner                                     | owner            |
| `maintenance_logs`       | `owner_id = auth.uid()`; admin                                        | owner                          | owner                                     | owner            |
| `services`               | any authenticated user (active only); admin all                       | admin                          | admin                                     | admin            |
| `technician_profiles`    | any authenticated user                                                | admin                          | self (bio, cities) / admin                | admin            |
| `technician_services`    | any authenticated user                                                | admin                          | admin                                     | admin            |
| `bookings`               | customer own; assigned technician; admin                              | customer (`customer_id = auth.uid()`, status `pending`, price must match the service) | via `set_booking_status()` only; admin assigns technician | none |
| `booking_status_history` | anyone who can see the booking                                        | function only                  | none                                      | none             |
| `ratings`                | any authenticated user                                                | customer of a `done` booking, once | none                                  | admin            |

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

### Phase 3: Reminders, odometer, history
- expo-notifications: permission flow, local notifications `reminder_days_before`
  ahead of due dates, rescheduled whenever tasks change
- Odometer update screen; mileage tasks recalculate
- `maintenance_logs` + history screen + add log entry (cost, date, notes)
- Yearly spending summary per asset

### Phase 4: Services, booking, technicians
- Migrations: `services`, `technician_profiles`, `technician_services`, `bookings`,
  `booking_status_history`, `set_booking_status()`
- Service catalog with fixed prices; one-tap "Book a technician" on a due task
- Booking detail with a status timeline (Supabase Realtime for live updates)
- Technician app: jobs list, accept/reject, "on the way", "done"

### Phase 5: Ratings, admin, polish, release
- Ratings after `done` (1–5 stars + comment); technician average
- Admin screens: services & prices, templates, technicians (verify, set role), assign bookings
- Empty/loading/error states, accessibility, app icon & splash
- README with screenshots and an architecture overview
- EAS build: `preview` profile → installable Android APK
