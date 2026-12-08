import type { MaintenanceTemplate } from '../types';

/** A template with sensible defaults; override only what a test cares about. */
export function template(overrides: Partial<MaintenanceTemplate> = {}): MaintenanceTemplate {
  return {
    id: overrides.code ?? 'tpl',
    code: 'tpl',
    asset_type: 'home',
    title_ar: 'ع',
    title_en: 'T',
    description_ar: 'ع',
    description_en: 'D',
    why_ar: 'ع',
    why_en: 'W',
    trigger: 'time',
    interval_days: 180,
    interval_km: null,
    season_month: null,
    active_from_month: null,
    active_to_month: null,
    lead_days: 14,
    lead_km: 500,
    cost_min_iqd: 10000,
    cost_max_iqd: 20000,
    per_unit: false,
    condition_key: null,
    ask_last_done: false,
    sort_order: 0,
    is_active: true,
    ...overrides,
  };
}

export const seasonBeforeApril = template({
  code: 'season_apr',
  trigger: 'season',
  interval_days: null,
  season_month: 4,
  lead_days: 30,
});

export const monthlyMayToSep = template({
  code: 'monthly',
  trigger: 'time',
  interval_days: 30,
  active_from_month: 5,
  active_to_month: 9,
  lead_days: 5,
});

export const oilChange = template({
  code: 'oil',
  asset_type: 'car',
  trigger: 'mileage',
  interval_km: 5000,
  interval_days: 180,
  lead_km: 500,
  lead_days: 14,
});

export const brakes = template({
  code: 'brakes',
  asset_type: 'car',
  trigger: 'mileage',
  interval_km: 10000,
  interval_days: null,
  lead_km: 1000,
});
