/**
 * The add/edit asset form: its state, validation and conversion (pure, unit-tested).
 */
import type { HomeFeatures } from '@/features/maintenance/generate';
import type { AssetType } from '@/features/maintenance/types';

import type { Asset, AssetInput, WaterHeaterType } from './types';

export const MIN_CAR_YEAR = 1980;
export const MAX_ODOMETER_KM = 3_000_000;

export type AssetFormState = {
  name: string;
  // home
  acSplitUnits: number;
  waterHeaterType: WaterHeaterType;
  hasWaterTank: boolean;
  hasRoFilter: boolean;
  // car (text, because they come from text fields)
  make: string;
  model: string;
  year: string;
  odometerKm: string;
};

export type AssetFormErrors = Partial<Record<'make' | 'model' | 'year' | 'odometerKm', string>>;

export const EMPTY_FORM: AssetFormState = {
  name: '',
  acSplitUnits: 2,
  waterHeaterType: 'electric',
  hasWaterTank: true,
  hasRoFilter: false,
  make: '',
  model: '',
  year: '',
  odometerKm: '',
};

/** Prefills the form from a saved asset (for editing). */
export function formFromAsset(asset: Asset): AssetFormState {
  const h = asset.home_details;
  const c = asset.car_details;
  return {
    ...EMPTY_FORM,
    name: asset.name,
    ...(h && {
      acSplitUnits: h.ac_split_units,
      waterHeaterType: h.water_heater_type,
      hasWaterTank: h.has_water_tank,
      hasRoFilter: h.has_ro_filter,
    }),
    ...(c && { make: c.make, model: c.model, year: String(c.year), odometerKm: String(c.odometer_km) }),
  };
}

/**
 * Reads a whole number typed by the user. Accepts Arabic-Indic (٠-٩) and
 * Persian (۰-۹) digits and ignores separators like "120,000". null if empty/invalid.
 */
export function parseWholeNumber(text: string): number | null {
  const ascii = text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\s,.٬٫]/g, '');
  if (!/^\d+$/.test(ascii)) return null;
  return Number(ascii);
}

/** The home features that decide which templates apply. */
export function homeFeaturesFromForm(form: AssetFormState): HomeFeatures {
  return {
    ac_split_units: form.acSplitUnits,
    water_heater_type: form.waterHeaterType,
    has_water_tank: form.hasWaterTank,
    has_ro_filter: form.hasRoFilter,
  };
}

/** Error keys (translated by the screen); empty object = valid. */
export function validateAssetForm(
  type: AssetType,
  form: AssetFormState,
  currentYear: number,
): AssetFormErrors {
  if (type === 'home') return {};
  const errors: AssetFormErrors = {};
  if (!form.make.trim()) errors.make = 'assets.errors.makeRequired';
  if (!form.model.trim()) errors.model = 'assets.errors.modelRequired';
  const year = parseWholeNumber(form.year);
  if (year === null || year < MIN_CAR_YEAR || year > currentYear + 1) errors.year = 'assets.errors.yearInvalid';
  const km = parseWholeNumber(form.odometerKm);
  if (km === null || km > MAX_ODOMETER_KM) errors.odometerKm = 'assets.errors.odometerInvalid';
  return errors;
}

/** Converts a valid form into what the API saves. Empty names get a sensible default. */
export function toAssetInput(type: AssetType, form: AssetFormState, defaultHomeName: string): AssetInput {
  if (type === 'home') {
    return {
      type,
      name: form.name.trim() || defaultHomeName,
      details: homeFeaturesFromForm(form),
    };
  }
  const make = form.make.trim();
  const model = form.model.trim();
  return {
    type,
    name: (form.name.trim() || `${make} ${model}`).slice(0, 60),
    details: {
      make,
      model,
      year: parseWholeNumber(form.year)!,
      odometer_km: parseWholeNumber(form.odometerKm)!,
    },
  };
}
