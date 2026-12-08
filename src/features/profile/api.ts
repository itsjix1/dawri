import { run } from '@/lib/request';
import { supabase } from '@/lib/supabase';

import type { Profile, ProfileUpdate } from './types';

/**
 * Returns the signed-in user's profile. If the row is missing (for example the
 * account was created before the database trigger existed), the database
 * function `ensure_profile()` creates it first. Throws on error or after 15 s.
 */
export async function loadOwnProfile(): Promise<Profile> {
  const profile = await run<Profile>(supabase.rpc('ensure_profile').single());
  if (!profile) throw new Error('Profile not found');
  return profile;
}

export async function updateProfile(userId: string, changes: ProfileUpdate): Promise<Profile> {
  return run<Profile>(
    supabase.from('profiles').update(changes).eq('id', userId).select('*').single(),
  );
}
