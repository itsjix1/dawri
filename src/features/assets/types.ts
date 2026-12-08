import type { HomeFeatures } from '@/features/maintenance/generate';
import type { AssetType } from '@/features/maintenance/types';

export type WaterHeaterType = HomeFeatures['water_heater_type'];
export const WATER_HEATER_TYPES: WaterHeaterType[] = ['electric', 'gas', 'solar', 'none'];

/** Mirrors `public.home_details`. */
export type HomeDetails = HomeFeatures & { asset_id: string };

/** Mirrors `public.car_details`. */
export type CarDetails = {
  asset_id: string;
  make: string;
  model: string;
  year: number;
  odometer_km: number;
  odometer_updated_at: string;
};

/** An asset with its details (exactly one of the two is set, matching `type`). */
export type Asset = {
  id: string;
  owner_id: string;
  type: AssetType;
  name: string;
  created_at: string;
  updated_at: string;
  home_details: HomeDetails | null;
  car_details: CarDetails | null;
};

/** What the add/edit form produces. */
export type HomeInput = HomeFeatures;
export type CarInput = Pick<CarDetails, 'make' | 'model' | 'year' | 'odometer_km'>;
export type AssetInput =
  | { type: 'home'; name: string; details: HomeInput }
  | { type: 'car'; name: string; details: CarInput };
