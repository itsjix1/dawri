import { supabase } from '@/lib/supabase';

import type { Profile, ProfileUpdate } from './types';

/** Give up on a request after this long, so the UI never waits forever. */
const REQUEST_TIMEOUT_MS = 15_000;

/** An AbortSignal that fires after `ms`. Call `clear()` when the request finishes. */
function timeoutSignal(ms: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

/**
 * Returns the signed-in user's profile. If the row is missing (for example the
 * account was created before the database trigger existed), the database
 * function `ensure_profile()` creates it first. Throws on error or timeout.
 */
export async function loadOwnProfile(): Promise<Profile> {
  const timeout = timeoutSignal(REQUEST_TIMEOUT_MS);
  try {
    const { data, error } = await supabase
      .rpc('ensure_profile')
      .abortSignal(timeout.signal)
      .single<Profile>();
    if (error) throw error;
    if (!data) throw new Error('Profile not found');
    return data;
  } finally {
    timeout.clear();
  }
}

export async function updateProfile(userId: string, changes: ProfileUpdate): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .update(changes)
    .eq('id', userId)
    .select('*')
    .single<Profile>();
  if (error) throw error;
  return data;
}
