/**
 * Turns stored tasks into what screens show (pure, unit-tested):
 * status, days/km left, and counts per status.
 */
import { daysBetween, type ISODate } from './dates';
import { compareUrgency, taskStatus } from './schedule';
import type { MaintenanceTask, MaintenanceTemplate, TaskStatus } from './types';

type TaskLike = Pick<MaintenanceTask, 'next_due_date' | 'next_due_km' | 'last_done_date'> & {
  template: MaintenanceTemplate;
  asset: { car_details: { odometer_km: number } | null };
};

export type WithStatus<T> = T & {
  status: TaskStatus;
  /** Days until the due date (negative = overdue). null if no due date. */
  daysLeft: number | null;
  /** Km until due (negative = overdue). null if not a mileage task. */
  kmLeft: number | null;
};

export function withStatus<T extends TaskLike>(task: T, today: ISODate): WithStatus<T> {
  const odometerKm = task.asset.car_details?.odometer_km ?? null;
  const status = taskStatus(
    task.template,
    { dueDate: task.next_due_date, dueKm: task.next_due_km, lastDoneDate: task.last_done_date },
    { today, odometerKm },
  );
  return {
    ...task,
    status,
    daysLeft: task.next_due_date ? daysBetween(today, task.next_due_date) : null,
    kmLeft: task.next_due_km !== null && odometerKm !== null ? task.next_due_km - odometerKm : null,
  };
}

/** Most urgent first. */
export function sortByUrgency<T extends { status: TaskStatus; next_due_date: ISODate | null }>(
  tasks: T[],
): T[] {
  return [...tasks].sort((a, b) =>
    compareUrgency({ status: a.status, dueDate: a.next_due_date }, { status: b.status, dueDate: b.next_due_date }),
  );
}

export type StatusCounts = Record<TaskStatus, number>;

export function countByStatus(tasks: { status: TaskStatus }[]): StatusCounts {
  const counts: StatusCounts = { overdue: 0, due_soon: 0, upcoming: 0, done: 0 };
  for (const t of tasks) counts[t.status] += 1;
  return counts;
}

/** Display order of the status groups on the asset screen. */
export const STATUS_ORDER: TaskStatus[] = ['overdue', 'due_soon', 'upcoming', 'done'];

export function groupByStatus<T extends { status: TaskStatus }>(tasks: T[]): Record<TaskStatus, T[]> {
  const groups: Record<TaskStatus, T[]> = { overdue: [], due_soon: [], upcoming: [], done: [] };
  for (const t of tasks) groups[t.status].push(t);
  return groups;
}
