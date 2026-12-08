/**
 * Which reminders to schedule, as a pure function ("now" is passed in).
 * Unit tests: ./__tests__/plan-test.ts
 *
 * - A task with a due date gets two: "due soon" at (due date − lead days) and "due today".
 * - Each car gets "update your odometer" on the 1st of the next months.
 * - All at 10:00 Baghdad time. Iraq is UTC+3 all year (no daylight saving), so
 *   10:00 in Baghdad = 07:00 UTC, whatever time zone the phone is set to.
 * - Only future times, soonest first, at most MAX_REMINDERS (iOS keeps only 64).
 */
import { addDays, makeDate, parts, type ISODate } from '@/features/maintenance/dates';

export const REMINDER_HOUR_BAGHDAD = 10;
const BAGHDAD_UTC_OFFSET_HOURS = 3;
export const MAX_REMINDERS = 60;
/** How many monthly odometer reminders to keep scheduled per car. */
export const ODOMETER_MONTHS_AHEAD = 3;

export type ReminderKind = 'lead' | 'due' | 'odometer';

export type PlannedReminder = {
  /** Stable id, e.g. `task:<id>:due`, so re-planning gives the same ids. */
  id: string;
  kind: ReminderKind;
  /** When to fire (milliseconds since 1970, UTC). */
  at: number;
  /** The screen to open when tapped. */
  url: string;
  taskId?: string;
  assetId: string;
  /** The due date (for the message text). */
  dueDate?: ISODate;
};

export type ReminderTask = {
  id: string;
  asset_id: string;
  next_due_date: ISODate | null;
  /** Done/skipped tasks are left out by the caller. */
  lead_days: number;
};

/** 10:00 in Baghdad on `date`, as a UTC timestamp. */
export function baghdadTime(date: ISODate, hour = REMINDER_HOUR_BAGHDAD): number {
  const { year, month, day } = parts(date);
  return Date.UTC(year, month - 1, day, hour - BAGHDAD_UTC_OFFSET_HOURS, 0, 0);
}

/** The first day of each of the next `count` months after `today`. */
function nextFirstsOfMonth(today: ISODate, count: number): ISODate[] {
  const { year, month } = parts(today);
  return Array.from({ length: count }, (_, i) => {
    const index = month - 1 + i + 1; // months after the current one, 0-based
    return makeDate(year + Math.floor(index / 12), (index % 12) + 1, 1);
  });
}

export function planReminders(
  tasks: ReminderTask[],
  carIds: string[],
  now: number,
  today: ISODate,
): PlannedReminder[] {
  const out: PlannedReminder[] = [];

  for (const task of tasks) {
    if (!task.next_due_date) continue; // mileage-only: covered by the odometer reminder
    const url = `/task/${task.id}`;
    const due = task.next_due_date;
    if (task.lead_days > 0) {
      out.push({
        id: `task:${task.id}:lead`,
        kind: 'lead',
        at: baghdadTime(addDays(due, -task.lead_days)),
        url,
        taskId: task.id,
        assetId: task.asset_id,
        dueDate: due,
      });
    }
    out.push({ id: `task:${task.id}:due`, kind: 'due', at: baghdadTime(due), url, taskId: task.id, assetId: task.asset_id, dueDate: due });
  }

  for (const carId of carIds) {
    for (const first of nextFirstsOfMonth(today, ODOMETER_MONTHS_AHEAD)) {
      out.push({
        id: `odometer:${carId}:${first.slice(0, 7)}`,
        kind: 'odometer',
        at: baghdadTime(first),
        url: `/asset/${carId}/odometer`,
        assetId: carId,
      });
    }
  }

  return out
    .filter((r) => r.at > now)
    .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
    .slice(0, MAX_REMINDERS);
}
