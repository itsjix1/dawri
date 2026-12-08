-- =============================================================================
-- Dawri · Fix: let signed-in users read their profile + recover a missing one
-- =============================================================================
-- The bug: the app got "permission denied for table profiles" (42501).
-- Newer Supabase projects do NOT automatically give the API roles access to new
-- tables. The first migration only granted UPDATE on some columns and never
-- granted SELECT, so nobody could read `profiles` (RLS never even ran).
--
-- What this changes:
--   1. GRANT SELECT on profiles to signed-in users. RLS still limits it:
--      users see only their own row, admins see all.
--   2. GRANT EXECUTE on is_admin(): the RLS policies call it as the user.
--   3. New `public.ensure_profile()`: returns the caller's profile and creates it
--      first if it is missing (e.g. the user signed up before the trigger existed).
--
-- Run once in the Supabase SQL editor, AFTER 20261207000001 and 20261208000001.
-- =============================================================================

-- 1 + 2. Privileges ------------------------------------------------------------------
grant usage on schema public to authenticated;
grant select on public.profiles to authenticated;
-- Re-stated so this file alone shows everything a signed-in user may do.
grant update (full_name, phone, city, preferred_language, reminder_days_before)
  on public.profiles to authenticated;
grant execute on function public.is_admin() to authenticated;

-- 3. Create-or-get the caller's own profile ----------------------------------------------
-- `security definer` so it can insert (users have no INSERT permission).
-- It can only ever touch the row of the user calling it (auth.uid()), and the
-- role is always the default `customer`.
create or replace function public.ensure_profile()
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid    uuid := (select auth.uid());
  meta   jsonb;
  avatar text;
  result public.profiles;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  select * into result from public.profiles where id = uid;
  if found then
    return result;
  end if;

  -- Missing: build it from the sign-up data, same rules as handle_new_user().
  select coalesce(raw_user_meta_data, '{}'::jsonb) into meta from auth.users where id = uid;
  avatar := coalesce(meta ->> 'avatar_url', meta ->> 'picture');

  insert into public.profiles (id, full_name, preferred_language, avatar_url)
  values (
    uid,
    coalesce(left(trim(coalesce(meta ->> 'full_name', meta ->> 'name')), 100), ''),
    case when meta ->> 'preferred_language' = 'en'
         then 'en'::public.app_language
         else 'ar'::public.app_language end,
    case when avatar like 'https://%' and char_length(avatar) <= 2048 then avatar end
  )
  on conflict (id) do nothing;

  select * into result from public.profiles where id = uid;
  return result;
end;
$$;

revoke execute on function public.ensure_profile() from public, anon;
grant execute on function public.ensure_profile() to authenticated;
