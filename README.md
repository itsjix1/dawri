# Dawri | دوري

**Preventive maintenance for homes and cars in Iraq · شريك الصيانة الوقائية**

Dawri helps people look after their home and car *before* things break. Add a home or a
car, get a maintenance schedule made for Iraq's climate, receive reminders, keep a history
of what you spent, and book a verified technician at a fixed price. It works fully in
Arabic (right-to-left) and English.

> Portfolio project: a real-world Expo + Supabase app with offline-friendly guest mode,
> database-enforced business rules, live updates and tests for the parts that matter.

## Screenshots

| Home | Task | Arabic, RTL | Booking |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/home.png" width="200" alt="Home"> | <img src="docs/screenshots/task.png" width="200" alt="Task"> | <img src="docs/screenshots/home-ar.png" width="200" alt="Arabic, RTL"> | <img src="docs/screenshots/booking-ar.png" width="200" alt="Booking"> |

## Download

Android APK: see the [latest release](https://github.com/itsjix1/dawri/releases/latest).

## Features

**For everyone (no sign-up needed)**
- First-launch onboarding: language, then three short slides; starts as a **guest**
- Homes (AC units, water heater, tank, RO filter) and cars (make, model, odometer)
- **Automatic schedule** from maintenance templates: by time, by mileage, or by season
  (e.g. "clean the AC before May"), with due / due-soon / overdue status
- "Mark as done" with date, km, cost and who did it; editable **history**
- **Spending**: this year, last year and a monthly bar chart per asset; total on Home
- **Local reminders** (10:00 Baghdad time, before and on the due day), a monthly
  "update your odometer" reminder per car, and a quick odometer screen
- Settings: language, light/dark theme, reminders, sounds and haptics

**Customers (account required to book)**
- Guests upgrade to an account (Google or email) and **keep all their data**
- **Book a technician**: service at a fixed price (per AC unit where it applies) → day and
  time slot → address → confirm
- Booking timeline with **live status updates**; cancel before the technician accepts
- **Rate the technician** (1–5 stars + comment) once the job is done

**Technicians**
- Jobs tab: new jobs, upcoming, recent; accept or reject, "on the way", "done"
- "Done" marks the customer's task as done and records the price in their history

**Admins**
- Bookings by status: assign / reassign or cancel, always with a reason
- Technicians: add by email, verify, specialties, cities and areas, activate / deactivate
- Services and fixed prices; maintenance templates (intervals, costs, AR/EN texts)

**Trust**
- Delete my account (everything, immediately), privacy policy, terms, About
- A friendly crash screen with "Restart" instead of a blank app

## Tech stack

| Area | Choice |
| --- | --- |
| App | Expo SDK 58, React Native 0.88, React 19, TypeScript, React Compiler |
| Navigation | Expo Router (file-based, typed routes, `Stack.Protected` guards) |
| Backend | Supabase: Auth (anonymous, email, Google OAuth with PKCE), Postgres, RLS, Realtime |
| Device | expo-notifications (local), expo-audio, expo-haptics, expo-sqlite (key-value storage) |
| i18n | i18next, Arabic + English, layout direction switched at runtime (no restart) |
| Quality | Jest (unit tests), PGlite database tests, ESLint, `tsc --noEmit` |
| Builds | EAS Build (`preview` profile → installable APK) |

## Architecture

```
src/
  app/                 Expo Router routes only (each file is a screen)
    _layout.tsx        providers, onboarding / auth guards, crash screen
    onboarding.tsx     first launch
    (auth)/            sign in / sign up (for guests switching account)
    (app)/             everything after start-up (account or guest)
      (tabs)/          Home, Assets, Bookings | Jobs (technicians) | Admin (admins), Settings
      admin/           admin screens (Stack.Protected: admins only)
  components/          reusable UI (AppText, Button, TextField, Screen, ListRow, StarRating…)
  features/<name>/     api.ts (all Supabase calls), types, pure rules + __tests__
  i18n/                i18next setup and locales/{ar,en}.json
  lib/                 supabase client, storage, request timeouts, live reload, logging
  providers/           auth, language, theme, onboarding, reminders, feedback
  theme/               colors (single source of truth), spacing, radius, typography
supabase/
  migrations/          SQL, applied in filename order
  seed/                demo technicians
  tests/               database tests (PGlite)
```

Business rules live in **pure functions** that take "today" as a parameter and have unit
tests next to them: the schedule maths (`features/maintenance/schedule.ts`), reminder
planning (`features/reminders/plan.ts`), spending summaries, booking rules and form checks.
Screens only call those and `api.ts`.

### Database

```mermaid
erDiagram
  profiles ||--o{ assets : owns
  assets ||--o| home_details : has
  assets ||--o| car_details : has
  assets ||--o{ maintenance_tasks : has
  maintenance_templates ||--o{ maintenance_tasks : "generates"
  assets ||--o{ maintenance_logs : history
  maintenance_tasks |o--o{ maintenance_logs : "done as"
  services ||--o{ service_templates : covers
  maintenance_templates ||--o{ service_templates : "covered by"
  profiles ||--o| technician_profiles : "is a"
  profiles ||--o{ bookings : "books (customer)"
  technician_profiles |o--o{ bookings : "assigned"
  services ||--o{ bookings : "for"
  bookings ||--o{ booking_events : timeline
  bookings ||--o| ratings : "rated"
  bookings |o--o| maintenance_logs : "creates when done"
```

### Security: Row Level Security and database-enforced rules

- **Every table has RLS** and explicit grants. Users read only their own homes, cars, tasks
  and history; technicians read only bookings assigned to them; admins read everything.
- **Users can never change their own role.** Roles change only through admin functions.
- **Bookings, history, ratings and admin actions have no direct write access.** They go
  through `security definer` functions that check who is calling and what is allowed:
  - `create_booking()`: no guests, own asset, active matching service, no double booking,
    date from tomorrow to +30 days, **price copied from the service** (the app can't send
    its own price), then **auto-assignment** (right specialty and city, same district
    first, least busy, best rated)
  - `set_booking_status()`: the status rules
    ```
    pending ─(auto/admin)→ assigned ─tech→ accepted ─tech→ on_the_way ─tech→ done
    assigned ─tech rejects→ next technician (or back to pending)
    customer cancels: pending / assigned       admin cancels: any open booking
    ```
    "Done" writes the history record and moves the task forward in the same transaction.
  - `rate_booking()`: only the customer, only when done, only once; the technician's
    average is recalculated in the database
  - `delete_my_account()`: deletes only the caller; the service key never leaves Supabase
- **Realtime**: the app subscribes to `bookings`, `booking_events` and `ratings`; RLS
  still decides which rows each user receives.

### How the schedule maths is tested

1. **Unit tests** (`npm test`) cover the schedule rules: time / mileage / season triggers,
   "whichever comes first" for mileage tasks with a time limit, season windows, month-end
   and leap-year dates, overdue / due-soon status, plus reminder planning in Baghdad time.
2. The same maths also exists **in SQL** (`next_due_after_completion()`), because the
   database moves a task forward when a technician finishes a job. **`npm run test:db`**
   runs every migration in [PGlite](https://pglite.dev) (Postgres in memory, no Docker) and
   compares the TypeScript and SQL versions on **2,000 random cases**, next to 145 checks of
   the RLS policies and booking, rating, admin and account-deletion rules.

## Run it locally

You need Node 22.18+ (Node 26 recommended), a free [Supabase](https://supabase.com) project
and the **Expo Go** app on an Android phone.

```bash
npm install
cp .env.example .env          # fill in your Supabase URL + publishable key
npx expo start                # scan the QR code with Expo Go
```

Set up the database in the Supabase **SQL Editor**: run every file in
`supabase/migrations/` in filename order. Then follow
[RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) (auth settings, redirect URLs) and
[docs/google-sign-in-setup.md](docs/google-sign-in-setup.md) for Google sign-in.

```bash
npx expo start --clear        # after changing .env
npm run typecheck             # TypeScript
npm run lint                  # ESLint
npm test                      # unit tests (Jest)
npm run test:db               # database tests (PGlite)
```

## Demo accounts

| Role | How to get it |
| --- | --- |
| **Guest** | Just open the app. |
| **Customer** | In the app: Settings → Create account (Google or email). Needed to book. |
| **Technician** | In Supabase → Authentication → Users → Add user (auto-confirm): `tech.home@example.com`, `tech.car@example.com`, `tech.all@example.com` with a password you choose, then run `supabase/seed/demo_technicians.sql`. Sign in with those in the app. |
| **Admin** | Create a normal account, then run in the SQL Editor:<br>`update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');` |

The demo technicians work in Baghdad (Karrada, Mansour, Zayouna) and Basra, so book in
those places to see auto-assignment.

## Project documents

- [PROJECT_PLAN.md](PROJECT_PLAN.md): schema, RLS table and the build phases
- [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md): every manual step before building an APK

## License

See [LICENSE](LICENSE).
