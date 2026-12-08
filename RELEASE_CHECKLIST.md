# Release checklist (before building the APK)

Every manual step outside the code, in order. Tick them off as you go.
Nothing here needs the `service_role` / secret key: it stays in the Supabase dashboard.

## 1. Code is ready

- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run test:db` all pass
- [ ] `app.json`: `version` is right (e.g. `1.0.0`); `android.package` is
      `com.itsjix1.dawri` (it can never change once the app is on Google Play)
- [ ] Screenshots added to `docs/screenshots/` (see README)
- [ ] Everything committed (`git status` is clean)

## 2. Supabase (Dashboard → your project)

**Database**
- [ ] SQL Editor: run every file in `supabase/migrations/` **in filename order**, once each:
  1. `20261207000001_profiles.sql`
  2. `20261208000001_profiles_google_metadata.sql`
  3. `20261209000001_profiles_grants_and_ensure_profile.sql`
  4. `20261210000001_assets_and_schedule.sql`
  5. `20261211000001_guest_mode.sql`
  6. `20261212000001_maintenance_logs.sql`
  7. `20261213000001_bookings.sql`
  8. `20261214000001_ratings.sql`
  9. `20261215000001_admin.sql`
  10. `20261216000001_delete_account.sql`
- [ ] Database → Publications → `supabase_realtime`: `bookings`, `booking_events` and
      `ratings` are listed (the migrations add them; this powers live updates)
- [ ] Advisors → Security Advisor: no errors

**Authentication**
- [ ] Sign In / Providers → **Allow anonymous sign-ins**: ON (guest mode)
- [ ] Sign In / Providers → **Allow manual linking**: ON (guests upgrading with Google)
- [ ] Sign In / Providers → **Email**: enabled, **Confirm email** ON
- [ ] Sign In / Providers → **Google**: enabled with the Web client ID + secret
      (see [docs/google-sign-in-setup.md](docs/google-sign-in-setup.md))
- [ ] URL Configuration → **Redirect URLs** contains (with **two** stars):
  - `dawri://**` (the APK)
  - `exp://**` (Expo Go while developing; you may remove it for a production project)

  If this list doesn't match, Google sign-in gets stuck on a loading page after picking
  an account, because Supabase sends the browser to the Site URL instead of the app.
- [ ] URL Configuration → **Site URL**: `dawri://auth/callback`
- [ ] Emails → SMTP: before real users, set up custom SMTP (the built-in sender only
      allows a few emails per hour and is meant for testing)
- [ ] Rate limits: defaults are fine for testing

**Accounts**
- [ ] Your admin account: sign up in the app, then in the SQL Editor:
  ```sql
  update public.profiles set role = 'admin'
  where id = (select id from auth.users where email = 'you@example.com');
  ```
- [ ] Demo technicians (optional): Authentication → Users → Add user → Create new user,
      tick **Auto Confirm User**, for `tech.home@example.com`, `tech.car@example.com`,
      `tech.all@example.com`; then run `supabase/seed/demo_technicians.sql`
- [ ] Real technicians: they sign up in the app, then Admin → Technicians → Add by email
      → set specialties and cities → **Verified**

**Plan**
- [ ] Free projects pause after a week without activity: open the dashboard before a demo,
      or upgrade the plan before real users

## 3. Google Cloud (console.cloud.google.com → your project)

- [ ] Google Auth Platform → **Clients**: one **Web application** client whose authorized
      redirect URI is exactly `https://<project-ref>.supabase.co/auth/v1/callback`
      (no Android client is needed: sign-in goes through Supabase's web page)
- [ ] **Branding**: app name `Dawri`, support email, authorized domain
      `<project-ref>.supabase.co`; add a privacy policy link if you host one
- [ ] **Data access**: only `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`
- [ ] **Audience**: either add every tester's Gmail as a **test user**, or **Publish app**
      (these basic scopes don't need Google's review)
- [ ] The client secret exists ONLY in the Supabase dashboard (never in the app, `.env` or git)

## 4. Expo account and EAS

- [ ] Create a free account at <https://expo.dev>
- [ ] Log in: `npx eas-cli@latest login`
- [ ] Link the project: `npx eas-cli@latest init` (adds `extra.eas.projectId` and `owner` to
      `app.json`), then commit that change
- [ ] Give the build the public Supabase values. `.env` is not uploaded to EAS (it's in
      `.gitignore`), so the APK would start without them and show the "Missing Supabase
      config" error:
  ```bash
  npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_SUPABASE_URL --value "https://<project-ref>.supabase.co" --visibility plaintext
  npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY --value "sb_publishable_..." --visibility plaintext
  ```
  (Only these two public values. Never the secret / service_role key.)
- [ ] Check them: `npx eas-cli@latest env:list --environment preview`

## 5. Build (when everything above is ticked)

```bash
npx eas-cli@latest build -p android --profile preview
```

The `preview` profile in `eas.json` builds an **APK** you can install directly. When it's
done, open the build page link on the phone (or scan its QR code), download and install it
(allow "install unknown apps" for the browser when Android asks).

## 6. Test the APK on a phone

- [ ] First launch shows the language choice and slides, then Home as a guest
- [ ] Google sign-in returns to the app (this uses `dawri://auth/callback`)
- [ ] Notifications: allow them after adding the first asset; Settings → Send test notification
- [ ] Book as a customer, finish as a technician, rate, check the admin tab
- [ ] Delete a test account from Settings
