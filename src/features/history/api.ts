import { getTask, type TaskWithContext } from '@/features/maintenance/api';
import { todayISO } from '@/features/maintenance/dates';
import { nextDueAfterCompletion } from '@/features/maintenance/schedule';
import { emitDataChanged } from '@/lib/data-events';
import { run } from '@/lib/request';
import { supabase } from '@/lib/supabase';

import type { LogInput, LogWithContext } from './types';

const LOG_SELECT =
  '*, template:maintenance_templates(title_ar, title_en, trigger), asset:assets(id, name, type)';

/** Newest first. All of the user's records, or one asset's. */
export async function listLogs(assetId?: string): Promise<LogWithContext[]> {
  let query = supabase
    .from('maintenance_logs')
    .select(LOG_SELECT)
    .order('performed_at', { ascending: false })
    .order('created_at', { ascending: false });
  if (assetId) query = query.eq('asset_id', assetId);
  return run<LogWithContext[]>(query);
}

export async function getLog(id: string): Promise<LogWithContext> {
  return run<LogWithContext>(supabase.from('maintenance_logs').select(LOG_SELECT).eq('id', id).single());
}

/** The task's next due date/km if it were done on this date at this km. */
function nextDueFor(task: TaskWithContext, input: LogInput) {
  const currentKm = task.asset.car_details?.odometer_km ?? null;
  const odometerKm = currentKm === null ? null : Math.max(currentKm, input.km ?? 0);
  return nextDueAfterCompletion(
    task.template,
    { date: input.performedAt, km: input.km },
    { today: todayISO(), odometerKm },
  );
}

/**
 * Saves a record. With a task, it is "Mark as done": the database also moves the
 * task forward (if this is its newest record) and raises the car's odometer.
 */
export async function addLog(assetId: string, task: TaskWithContext | null, input: LogInput): Promise<string> {
  const next = task ? nextDueFor(task, input) : null;
  const id = await run<string>(
    supabase.rpc('add_maintenance_log', {
      p_asset_id: assetId,
      p_task_id: task?.id ?? null,
      p_title: input.title,
      p_performed_at: input.performedAt,
      p_km: input.km,
      p_cost: input.costIqd,
      p_by: input.performedBy,
      p_notes: input.notes,
      p_next_due_date: next?.dueDate ?? null,
      p_next_due_km: next?.dueKm ?? null,
    }),
  );
  emitDataChanged();
  return id;
}

/** Edits a record. If it is the task's newest record, the task follows the new date/km. */
export async function updateLog(log: LogWithContext, input: LogInput): Promise<void> {
  const task = log.task_id ? await getTask(log.task_id).catch(() => null) : null;
  const next = task ? nextDueFor(task, input) : null;
  await run(
    supabase.rpc('update_maintenance_log', {
      p_log_id: log.id,
      p_title: input.title,
      p_performed_at: input.performedAt,
      p_km: input.km,
      p_cost: input.costIqd,
      p_by: input.performedBy,
      p_notes: input.notes,
      p_next_due_date: next?.dueDate ?? null,
      p_next_due_km: next?.dueKm ?? null,
    }),
  );
  emitDataChanged();
}

/** Deletes a record. If it was the task's newest, the task goes back to how it was before. */
export async function deleteLog(id: string): Promise<void> {
  await run(supabase.rpc('delete_maintenance_log', { p_log_id: id }));
  emitDataChanged();
}
