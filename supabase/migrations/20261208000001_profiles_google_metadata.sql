-- =============================================================================
-- Dawri · Google sign-in: fill new profiles from Google's account data
-- =============================================================================
-- What this changes:
--   1. Adds `profiles.avatar_url` (the Google profile picture)
--   2. Updates `handle_new_user()` so a profile created by Google sign-in gets the
--      user's name and picture. Email sign-up keeps working exactly as before.
--
-- Where the data comes from: Supabase copies the Google account data into
-- `auth.users.raw_user_meta_data`, e.g.
--   { "full_name": "Sara Ali", "name": "Sara Ali",
--     "avatar_url": "https://lh3.googleusercontent.com/...", "picture": "https://..." }
-- Email sign-up sends { "full_name", "preferred_language" } from the app instead.
--
-- Run once in the Supabase SQL editor, after 20261207000001_profiles.sql.
-- =============================================================================

-- 1. New column ------------------------------------------------------------------
-- Users cannot change it through the API: the column grant from the first migration
-- only allows full_name, phone, city, preferred_language and reminder_days_before.
alter table public.profiles
  add column avatar_url text
  check (avatar_url is null or (avatar_url like 'https://%' and char_length(avatar_url) <= 2048));

-- 2. Trigger function ---------------------------------------------------------------
-- `create or replace` keeps the existing trigger and permissions; only the body changes.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta   jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  avatar text  := coalesce(meta ->> 'avatar_url', meta ->> 'picture');
begin
  insert into public.profiles (id, full_name, preferred_language, avatar_url)
  values (
    new.id,
    -- email sign-up sends `full_name`; Google sends both `full_name` and `name`
    coalesce(left(trim(coalesce(meta ->> 'full_name', meta ->> 'name')), 100), ''),
    case when meta ->> 'preferred_language' = 'en'
         then 'en'::public.app_language
         else 'ar'::public.app_language end,
    -- only keep a safe https link (anything else is ignored rather than failing sign-up)
    case when avatar like 'https://%' and char_length(avatar) <= 2048 then avatar end
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
