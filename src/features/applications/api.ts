import { run } from '@/lib/request';
import { supabase } from '@/lib/supabase';

import type { ApplicationValues } from './form';
import type { ApplicationStatus, TechnicianApplication } from './types';

/** The user's newest application (null = never applied). */
export async function getMyLatestApplication(userId: string): Promise<TechnicianApplication | null> {
  const rows = await run<TechnicianApplication[]>(
    supabase
      .from('technician_applications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1),
  );
  return rows[0] ?? null;
}

/** Sends the application. The database checks the rules again (one pending at a time). */
export async function applyAsTechnician(v: ApplicationValues): Promise<void> {
  await run(
    supabase.rpc('apply_as_technician', {
      p_full_name: v.fullName,
      p_phone: v.phone,
      p_specialties: v.specialties,
      p_city: v.city,
      p_areas: v.areas,
      p_experience_years: v.experienceYears,
      p_experience: v.experience,
    }),
  );
}

// ------------------------------------------------------------------------------ admin
/** Pending first (oldest first, so nobody waits too long), then the reviewed ones. */
export async function listApplications(status: ApplicationStatus | 'all'): Promise<TechnicianApplication[]> {
  let query = supabase.from('technician_applications').select('*').order('created_at', { ascending: status === 'pending' }).limit(200);
  if (status !== 'all') query = query.eq('status', status);
  return run<TechnicianApplication[]>(query);
}

export async function getApplication(id: string): Promise<TechnicianApplication> {
  return run<TechnicianApplication>(supabase.from('technician_applications').select('*').eq('id', id).single());
}

/** Approve (the person becomes a verified technician) or reject with a reason. */
export async function reviewApplication(id: string, approve: boolean, note: string | null): Promise<void> {
  await run(
    supabase.rpc('review_technician_application', { p_id: id, p_approve: approve, p_note: note }),
  );
}
