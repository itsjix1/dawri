import type { AssetType } from '@/features/maintenance/types';

export type ApplicationStatus = 'pending' | 'approved' | 'rejected';

/** Mirrors `public.technician_applications`. */
export type TechnicianApplication = {
  id: string;
  user_id: string;
  full_name: string;
  phone: string;
  specialties: AssetType[];
  /** City code, as in src/features/bookings/cities.ts */
  city: string;
  areas: string[];
  experience_years: number;
  experience: string | null;
  status: ApplicationStatus;
  /** The admin's reason or welcome message. */
  admin_note: string | null;
  reviewed_at: string | null;
  created_at: string;
};
