import type { Language } from '@/i18n';

export type UserRole = 'customer' | 'technician' | 'admin';

/** Mirrors the `public.profiles` table (supabase/migrations/*_profiles*.sql). */
export type Profile = {
  id: string;
  full_name: string;
  phone: string | null;
  city: string | null;
  role: UserRole;
  preferred_language: Language;
  reminder_days_before: number;
  /** Google profile picture (set automatically on Google sign-up). */
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
};

/** The columns a user is allowed to change on their own profile. */
export type ProfileUpdate = Partial<
  Pick<Profile, 'full_name' | 'phone' | 'city' | 'preferred_language' | 'reminder_days_before'>
>;
