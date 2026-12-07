# Dawri | دوري

**Your preventive maintenance partner · شريك الصيانة الوقائية**

Dawri helps people in Iraq look after their homes and cars *before* things break.
Register your assets, get an automatic maintenance schedule, receive reminders, and
book a trusted technician at a fixed price.

- Expo SDK 58 · TypeScript · Expo Router
- Supabase (Auth, Postgres, Row Level Security)
- Arabic and English with full right-to-left support

See [PROJECT_PLAN.md](PROJECT_PLAN.md) for the database schema and the build phases.

## Run it locally

```bash
npm install
cp .env.example .env          # fill in your Supabase URL + publishable key
npx expo start                # scan the QR code with Expo Go (Android)
```

Useful commands:

```bash
npx expo start --clear        # after changing .env
npm run typecheck             # TypeScript check
npm run lint                  # ESLint
```

Database migrations live in `supabase/migrations/` and are applied in filename order
(paste each one into the Supabase SQL editor).
