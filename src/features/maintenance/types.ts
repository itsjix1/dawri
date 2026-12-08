import type { ISODate } from './dates';

export type AssetType = 'home' | 'car';
export type TaskTrigger = 'time' | 'mileage' | 'season';
export type ConditionKey =
  | 'has_ac'
  | 'has_water_heater'
  | 'has_gas_heater'
  | 'has_water_tank'
  | 'has_ro_filter';

/** Mirrors `public.maintenance_templates`. */
export type MaintenanceTemplate = {
  id: string;
  code: string;
  asset_type: AssetType;
  title_ar: string;
  title_en: string;
  description_ar: string;
  description_en: string;
  why_ar: string;
  why_en: string;
  trigger: TaskTrigger;
  interval_days: number | null;
  interval_km: number | null;
  season_month: number | null;
  active_from_month: number | null;
  active_to_month: number | null;
  lead_days: number;
  lead_km: number;
  cost_min_iqd: number;
  cost_max_iqd: number;
  per_unit: boolean;
  condition_key: ConditionKey | null;
  ask_last_done: boolean;
  sort_order: number;
  is_active: boolean;
};

/** The parts of a template the schedule maths needs. */
export type ScheduleRule = Pick<
  MaintenanceTemplate,
  | 'trigger'
  | 'interval_days'
  | 'interval_km'
  | 'season_month'
  | 'active_from_month'
  | 'active_to_month'
  | 'lead_days'
  | 'lead_km'
>;

/** Mirrors `public.maintenance_tasks`. */
export type MaintenanceTask = {
  id: string;
  asset_id: string;
  owner_id: string;
  template_id: string;
  last_done_date: ISODate | null;
  last_done_km: number | null;
  next_due_date: ISODate | null;
  next_due_km: number | null;
  created_at: string;
  updated_at: string;
};

/** A task before it is saved (what create_asset() and inserts receive). */
export type TaskDraft = Pick<
  MaintenanceTask,
  'template_id' | 'last_done_date' | 'last_done_km' | 'next_due_date' | 'next_due_km'
>;

/** Calculated in the app, never stored (so it can't go stale). */
export type TaskStatus = 'overdue' | 'due_soon' | 'upcoming' | 'done';
