import type { TFunction } from 'i18next';

import type { Language } from '@/i18n';
import { formatNumber } from '@/lib/format';

import type { Asset } from './types';

/** One line under the asset name: "AC units: 3 · Gas water heater" / "Toyota Corolla 2018 · 120,000 km". */
export function assetSubtitle(asset: Asset, t: TFunction, lang: Language): string {
  if (asset.car_details) {
    const c = asset.car_details;
    return `${c.make} ${c.model} ${c.year} · ${t('assets.km', { km: formatNumber(c.odometer_km, lang) })}`;
  }
  if (asset.home_details) {
    const h = asset.home_details;
    return `${t('assets.acUnits', { n: formatNumber(h.ac_split_units, lang) })} · ${t(
      `assets.heaterShort.${h.water_heater_type}`,
    )}`;
  }
  return '';
}

export const ASSET_ICON = { home: 'home', car: 'car-sport' } as const;
