-- =============================================================================
-- Dawri · Guest mode (Supabase anonymous sign-in)
-- =============================================================================
-- How guests work:
--   The app signs a first-time user in "anonymously". They get a real auth user
--   (role `authenticated`, `is_anonymous = true`) with no email and no name, so all
--   existing RLS policies (`owner_id = auth.uid()`) keep working for them.
--   When they create an account we ADD an email or Google identity to that same
--   user, so their id, and therefore all their assets and tasks, stay the same.
--
-- Already fine, no change needed:
--   * handle_new_user() runs for guests too: there is no metadata, so it saves
--     full_name = '' and preferred_language from the app (default 'ar').
--   * ensure_profile() works for guests the same way.
--
-- What this adds:
--   1. public.is_guest(): for later policies (e.g. "guests cannot book a technician")
--   2. public.sync_profile_from_account(): after a guest links Google, fill their
--      empty name / photo from the Google account. Linking does not insert a new
--      auth user, so the sign-up trigger does not run again.
--
-- Run once in the Supabase SQL editor, after 20261210000001_assets_and_schedule.sql.
-- =============================================================================

-- 1. Is the caller a guest? ---------------------------------------------------------
-- Reads auth.users instead of the token: right after linking, the token can still say
-- `is_anonymous: true` until it is refreshed.
-- Use it in a RESTRICTIVE policy, for example:
--   create policy "bookings: no guests" on public.bookings as restrictive
--     for insert to authenticated with check (not public.is_guest());
create or replace function public.is_guest()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select u.is_anonymous from auth.users u where u.id = (select auth.uid())),
    true
  );
$$;

revoke execute on function public.is_guest() from public, anon;
grant execute on function public.is_guest() to authenticated;

-- 2. Fill an empty profile from the linked account -------------------------------------
-- Only fills fields that are still empty, so it never overwrites what the user typed.
-- Looks at the account metadata first (email upgrade sends `full_name` there), then at
-- the newest linked identity (Google puts `full_name`/`name` and `avatar_url`/`picture`).
create or replace function public.sync_profile_from_account()
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid    uuid := (select auth.uid());
  meta   jsonb;
  ident  jsonb;
  name   text;
  avatar text;
  result public.profiles;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  perform public.ensure_profile();

  select coalesce(raw_user_meta_data, '{}'::jsonb) into meta from auth.users where id = uid;
  select coalesce(identity_data, '{}'::jsonb) into ident
    from auth.identities
    where user_id = uid
    order by created_at desc
    limit 1;
  ident := coalesce(ident, '{}'::jsonb);

  name := left(trim(coalesce(
    meta ->> 'full_name', meta ->> 'name', ident ->> 'full_name', ident ->> 'name'
  )), 100);
  avatar := coalesce(
    meta ->> 'avatar_url', meta ->> 'picture', ident ->> 'avatar_url', ident ->> 'picture'
  );

  update public.profiles p
  set full_name  = case when p.full_name = '' and name is not null then name else p.full_name end,
      avatar_url = case
                     when p.avatar_url is null and avatar like 'https://%'
                          and char_length(avatar) <= 2048 then avatar
                     else p.avatar_url
                   end
  where p.id = uid
  returning * into result;

  return result;
end;
$$;

revoke execute on function public.sync_profile_from_account() from public, anon;
grant execute on function public.sync_profile_from_account() to authenticated;

-- Cleaning up (optional, run by hand now and then): Supabase never deletes guests
-- who left. This removes guests inactive for 30+ days, and their data (cascade):
--   delete from auth.users
--   where is_anonymous and coalesce(last_sign_in_at, created_at) < now() - interval '30 days';
