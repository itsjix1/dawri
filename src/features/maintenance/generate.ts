/**
 * Building an asset's schedule from the templates (pure functions, unit-tested).
 */
import { addDays, type ISODate } from './dates';
import { nextDue, type LastDone } from './schedule';
import type { ConditionKey, MaintenanceTemplate, TaskDraft } from './types';

/** The home details that decide which templates apply. */
export type HomeFeatures = {
  ac_split_units: number;
  water_heater_type: 'none' | 'electric' | 'gas' | 'solar';
  has_water_tank: boolean;
  has_ro_filter: boolean;
};

/** Does this home have what the template needs? (Cars have no conditions yet.) */
export function conditionMet(key: ConditionKey | null, home: HomeFeatures | null): boolean {
  if (key === null) return true;
  if (!home) return false;
  switch (key) {
    case 'has_ac':
      return home.ac_split_units > 0;
    case 'has_water_heater':
      return home.water_heater_type !== 'none';
    case 'has_gas_heater':
      return home.water_heater_type === 'gas';
    case 'has_water_tank':
      return home.has_water_tank;
    case 'has_ro_filter':
      return home.has_ro_filter;
  }
}

/** The active templates that apply to this asset, in display order. */
export function applicableTemplates(
  templates: MaintenanceTemplate[],
  assetType: 'home' | 'car',
  home: HomeFeatures | null,
): MaintenanceTemplate[] {
  return templates
    .filter((t) => t.is_active && t.asset_type === assetType && conditionMet(t.condition_key, home))
    .sort((a, b) => a.sort_order - b.sort_order);
}

// --- "When did you last do this?" -------------------------------------------------------------

/** The answers offered in the add-asset flow. */
export const LAST_DONE_ANSWERS = [
  'this_month',
  'one_to_three_months',
  'three_to_six_months',
  'six_to_twelve_months',
  'over_a_year',
  'unknown',
] as const;
export type LastDoneAnswer = (typeof LAST_DONE_ANSWERS)[number];

/** Roughly how many days ago each answer means (the middle of the range). */
const DAYS_AGO: Record<Exclude<LastDoneAnswer, 'unknown'>, number> = {
  this_month: 15,
  one_to_three_months: 60,
  three_to_six_months: 135,
  six_to_twelve_months: 270,
  over_a_year: 400,
};

/**
 * Average driving in Iraq, used to estimate the odometer reading when the user
 * only remembers WHEN they last did a car task: about 16,000 km a year.
 * The estimate is replaced by the real reading the first time they mark it done.
 */
export const AVERAGE_KM_PER_DAY = 45;

/** Turns an answer into an approximate last-done date (and km for cars). */
export function lastDoneFromAnswer(
  answer: LastDoneAnswer,
  today: ISODate,
  odometerKm: number | null,
): LastDone {
  if (answer === 'unknown') return { lastDoneDate: null, lastDoneKm: null };
  const daysAgo = DAYS_AGO[answer];
  return {
    lastDoneDate: addDays(today, -daysAgo),
    lastDoneKm:
      odometerKm === null ? null : Math.max(0, odometerKm - daysAgo * AVERAGE_KM_PER_DAY),
  };
}

// --- Building and syncing tasks ---------------------------------------------------------------

/**
 * The first tasks for a new asset. Templates without an answer are treated as
 * "unknown", which makes time/mileage tasks due soon (season tasks use the calendar).
 */
export function buildInitialTasks(
  templates: MaintenanceTemplate[],
  answers: Partial<Record<string, LastDoneAnswer>>,
  today: ISODate,
  odometerKm: number | null,
): TaskDraft[] {
  return templates.map((t) => {
    const last = lastDoneFromAnswer(answers[t.id] ?? 'unknown', today, odometerKm);
    const due = nextDue(t, last, { today, odometerKm });
    return {
      template_id: t.id,
      last_done_date: last.lastDoneDate,
      last_done_km: last.lastDoneKm,
      next_due_date: due.dueDate,
      next_due_km: due.dueKm,
    };
  });
}

/**
 * After editing an asset (e.g. adding an RO filter or removing all AC units):
 * which tasks to add for newly applicable templates, and which to remove.
 */
export function planTaskSync(
  applicable: MaintenanceTemplate[],
  existing: { id: string; template_id: string }[],
  today: ISODate,
  odometerKm: number | null,
): { toInsert: TaskDraft[]; toDeleteIds: string[] } {
  const wanted = new Set(applicable.map((t) => t.id));
  const have = new Set(existing.map((t) => t.template_id));
  return {
    toInsert: buildInitialTasks(
      applicable.filter((t) => !have.has(t.id)),
      {},
      today,
      odometerKm,
    ),
    toDeleteIds: existing.filter((t) => !wanted.has(t.template_id)).map((t) => t.id),
  };
}

// --- Cost -------------------------------------------------------------------------------

/** Estimated cost in IQD; per-unit templates are multiplied by the number of AC units. */
export function estimatedCost(
  template: Pick<MaintenanceTemplate, 'cost_min_iqd' | 'cost_max_iqd' | 'per_unit'>,
  home: Pick<HomeFeatures, 'ac_split_units'> | null,
): { min: number; max: number } {
  const units = template.per_unit ? Math.max(1, home?.ac_split_units ?? 1) : 1;
  return { min: template.cost_min_iqd * units, max: template.cost_max_iqd * units };
}
