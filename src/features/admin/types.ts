import type { BookingStatus, PricingType } from '@/features/bookings/types';
import type { AssetType } from '@/features/maintenance/types';

/** A service as the admin sees it (inactive ones too). */
export type AdminService = {
  id: string;
  code: string;
  asset_type: AssetType;
  title_ar: string;
  title_en: string;
  description_ar: string;
  description_en: string;
  pricing_type: PricingType;
  price_iqd: number;
  price_max_iqd: number | null;
  per_unit: boolean;
  duration_minutes: number;
  sort_order: number;
  is_active: boolean;
  template_ids: string[];
};

export type AdminTechnician = {
  id: string;
  full_name: string;
  phone: string | null;
  specialties: AssetType[];
  cities: string[];
  areas: string[];
  is_verified: boolean;
  is_active: boolean;
  rating_avg: number | null;
  rating_count: number;
  open_jobs: number;
};

export type BookingFilter = 'open' | 'unassigned' | BookingStatus | 'all';
