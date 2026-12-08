# Google sign-in setup (beginner guide)

Dawri signs in with Google through **Supabase OAuth** in an in-app browser (PKCE flow).
Google talks only to Supabase, and Supabase sends the user back to the app.

```
App ──opens──▶ Supabase ──▶ Google account picker ──▶ Supabase callback ──▶ back to the app
                         (https://<project-ref>.supabase.co/auth/v1/callback)   (exp://… or dawri://…)
```

> 🔒 The **Google client secret** goes ONLY into the Supabase dashboard.
> Never put it in the app, in `.env`, or in git.

Replace `<project-ref>` below with the part before `.supabase.co` in your
`EXPO_PUBLIC_SUPABASE_URL`.

## Part A: Google Cloud Console

1. Open <https://console.cloud.google.com/>, sign in, and create a new project
   (top bar → project picker → **New project**), for example `Dawri`. Select it.
2. Menu ☰ → **APIs & Services** → **OAuth consent screen**. This opens
   **Google Auth Platform**. Click **Get started**:
   - App name: `Dawri`, User support email: your email
   - Audience: **External**
   - Contact email: your email → agree → **Create**
3. **Branding** (left menu):
   - Authorized domains → **Add domain** → `<project-ref>.supabase.co`
   - Leave the logo empty for now (adding a logo requires Google's review).
   - **Save**
4. **Audience**: while the status is **Testing**, only test users can sign in.
   Click **Add users** and add your own Gmail (and any testers). When you're ready
   for everyone, click **Publish app**. The basic scopes below don't need a review.
5. **Data Access** → **Add or remove scopes** → tick `openid`,
   `.../auth/userinfo.email`, and `.../auth/userinfo.profile` → **Update** → **Save**.
6. **Clients** → **Create client**:
   - Application type: **Web application** (yes, even for the Android app: the
     browser flow always goes through Supabase's web callback)
   - Name: `Dawri Supabase`
   - Authorized JavaScript origins: leave empty
   - Authorized redirect URIs → **Add URI** →
     `https://<project-ref>.supabase.co/auth/v1/callback`
   - **Create**
7. Copy the **Client ID** and **Client secret** right away. Google may show the
   secret only once, so you can also **Download JSON** and keep that file somewhere
   safe *outside* the project folder.

## Part B: Supabase dashboard

8. <https://supabase.com/dashboard> → your project → **Authentication** →
   **Sign In / Providers** → **Google** → turn on **Enable Sign in with Google**.
   - **Client IDs**: paste the Client ID from step 7
   - **Client Secret (for OAuth)**: paste the Client secret from step 7
   - Check that the **Callback URL** shown there is exactly the one you pasted in step 6.
   - **Save**
9. **Authentication** → **URL Configuration** → **Redirect URLs** → **Add URL**, and
   add both:
   - `exp://**`: Expo Go during development (its address changes with your Wi-Fi IP)
   - `dawri://**`: the installed APK
   Leave **Site URL** as it is (email confirmation links use it).
10. **SQL Editor** → paste and run
    `supabase/migrations/20261208000001_profiles_google_metadata.sql`.
    New Google users then get a profile with their name and picture.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `redirect_uri_mismatch` from Google | Step 6 URI must match Supabase's Callback URL exactly (https, no trailing slash). |
| "Access blocked: app has not completed verification" / not a test user | Add your Gmail in step 4, or publish the app. |
| Browser **keeps loading** (or goes to `localhost:3000`) after picking the account | Supabase didn't accept the app's return address and sent the browser to the Site URL. In Expo Go the address is `exp://<your-ip>:<port>/--/auth/callback` and the IP **and port** change (8081 → 8082 when 8081 is busy). Add `exp://**` and `dawri://**` (two stars) in step 9. In development the exact URL is printed in the Metro log as `[auth] Google redirect URL`. |
| "This Google account already has its own Dawri account" when creating an account as a guest | That Google account already signed in to Dawri before. Sign in with it instead (the guest data stays on the guest account), or pick another Google account. |
| "Sign-in took too long" | The phone lost connection while finishing sign-in. Try again. |
| "Unsupported provider: provider is not enabled" | Step 8 not saved. |
| Signed in but name/picture missing | Run the migration in step 10 (only affects users created after it). |
