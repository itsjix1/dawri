import type { AssetType } from '@/features/maintenance/types';

/** Mirrors `public.area_requests` ("Notify me"), with the person (admin list only). */
export type AreaRequest = {
  id: string;
  user_id: string;
  asset_type: AssetType;
  service_id: string | null;
  city: string;
  area: string | null;
  status: 'open' | 'handled';
  created_at: string;
  profile?: { full_name: string; phone: string | null } | null;
};

/** Requests for the same home/car type and city, for the admin. */
export type AreaRequestGroup = {
  assetType: AssetType;
  city: string;
  requests: AreaRequest[];
  /** Districts people mentioned, most asked first. */
  areas: string[];
  newest: string;
};
