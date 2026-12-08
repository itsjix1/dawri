import { raiseOdometer } from '@/features/assets/api';
import type { Asset } from '@/features/assets/types';
import { run } from '@/lib/request';
import { supabase } from '@/lib/supabase';

import { todayISO, type ISODate } from './dates';
import { applicableTemplates, planTaskSync } from './generate';
import { nextDueAfterCompletion } from './schedule';
import type { AssetType, MaintenanceTask, MaintenanceTemplate } from './types';

/** A task together with what's needed to show it and calculate its status. */
export type TaskWithContext = MaintenanceTask & {
  template: MaintenanceTemplate;
  asset: {
    id: string;
    name: string;
    type: AssetType;
    home_details: { ac_split_units: number } | null;
    car_details: { odometer_km: number } | null;
  };
};

const TASK_SELECT =
  '*, template:maintenance_templates(*), asset:assets(id, name, type, home_details(ac_split_units), car_details(odometer_km))';

type Related<T> = T | T[] | null;
type TaskRow = Omit<TaskWithContext, 'asset'> & {
  asset: Omit<TaskWithContext['asset'], 'home_details' | 'car_details'> & {
    home_details: Related<{ ac_split_units: number }>;
    car_details: Related<{ odometer_km: number }>;
  };
};

function one<T>(value: Related<T>): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function toTask(row: TaskRow): TaskWithContext {
  return {
    ...row,
    asset: { ...row.asset, home_details: one(row.asset.home_details), car_details: one(row.asset.car_details) },
  };
}

/** Active templates for an asset type, in display order. */
export async function listTemplates(assetType: AssetType): Promise<MaintenanceTemplate[]> {
  return run<MaintenanceTemplate[]>(
    supabase
      .from('maintenance_templates')
      .select('*')
      .eq('asset_type', assetType)
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
  );
}

/** All of the user's tasks, or only one asset's. */
export async function listTasks(assetId?: string): Promise<TaskWithContext[]> {
  let query = supabase.from('maintenance_tasks').select(TASK_SELECT);
  if (assetId) query = query.eq('asset_id', assetId);
  const rows = await run<TaskRow[]>(query);
  return rows.map(toTask);
}

export async function getTask(id: string): Promise<TaskWithContext> {
  const row = await run<TaskRow>(supabase.from('maintenance_tasks').select(TASK_SELECT).eq('id', id).single());
  return toTask(row);
}

/**
 * Marks a task done on `date` (and at `km` for cars): stores it as the last
 * completion and moves the next due date/km forward. A higher km reading also
 * updates the car's odometer.
 */
export async function completeTask(
  task: TaskWithContext,
  done: { date: ISODate; km: number | null },
): Promise<void> {
  const currentKm = task.asset.car_details?.odometer_km ?? null;
  const odometerKm = currentKm === null ? null : Math.max(currentKm, done.km ?? 0);
  const next = nextDueAfterCompletion(task.template, done, { today: todayISO(), odometerKm });

  await run(
    supabase
      .from('maintenance_tasks')
      .update({
        last_done_date: done.date,
        last_done_km: done.km,
        next_due_date: next.dueDate,
        next_due_km: next.dueKm,
      })
      .eq('id', task.id),
  );

  if (currentKm !== null && done.km !== null) {
    await raiseOdometer(task.asset.id, currentKm, done.km);
  }
}

/**
 * After an asset is edited: add tasks for templates that now apply (e.g. an RO
 * filter was added) and remove the ones that no longer do (e.g. 0 AC units).
 */
export async function syncTasksForAsset(asset: Asset): Promise<void> {
  const [templates, existing] = await Promise.all([
    listTemplates(asset.type),
    run<{ id: string; template_id: string }[]>(
      supabase.from('maintenance_tasks').select('id, template_id').eq('asset_id', asset.id),
    ),
  ]);
  const applicable = applicableTemplates(templates, asset.type, asset.home_details);
  const plan = planTaskSync(applicable, existing, todayISO(), asset.car_details?.odometer_km ?? null);

  if (plan.toInsert.length > 0) {
    await run(
      supabase.from('maintenance_tasks').insert(plan.toInsert.map((d) => ({ ...d, asset_id: asset.id }))),
    );
  }
  if (plan.toDeleteIds.length > 0) {
    await run(supabase.from('maintenance_tasks').delete().in('id', plan.toDeleteIds));
  }
}
