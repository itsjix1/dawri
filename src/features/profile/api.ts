import { supabase } from '@/lib/supabase';

import type { Profile, ProfileUpdate } from './types';

export async function fetchProfile(userId: string): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single<Profile>();
  if (error) throw error;
  return data;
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
