/**
 * The maintenance schedule rules, as pure functions (no database, no clock:
 * "today" is always passed in). Unit tests: ./__tests__/schedule-test.ts
 *
 * Three kinds of rule (a template's `trigger`):
 * - time:    every N days, optionally only inside a window of months (e.g. May–Sep)
 * - mileage: every N km, optionally ALSO every N days, "whichever comes first"
 * - season:  once a year, done BEFORE a month (e.g. before April = by 31 March)
 *
 * Status of a task, worst first: overdue → due soon (within the lead time) →
 * done (completed in the last few days) → upcoming.
 */
import {
  addDays,
  daysBetween,
  lastDayOfMonth,
  makeDate,
  parts,
  type ISODate,
} from './dates';
import type { ScheduleRule, TaskStatus } from './types';

/** A season task done up to this many days after its deadline still counts (late but done). */
export const SEASON_GRACE_DAYS = 60;
/** ...and one done up to this many days before the deadline counts too (done early). */
export const SEASON_EARLY_DAYS = 180;
/** A task completed this recently shows as "done" (unless it's already due again). */
export const DONE_RECENT_DAYS = 14;

export type LastDone = {
  /** null = unknown */
  lastDoneDate: ISODate | null;
  /** null = unknown (or not a car) */
  lastDoneKm: number | null;
};

export type ScheduleContext = {
  today: ISODate;
  /** The car's current odometer. null for homes. */
  odometerKm: number | null;
};

export type Due = { dueDate: ISODate | null; dueKm: number | null };

// --- Season helpers -----------------------------------------------------------------

/** The deadline for "before `month`" in a year: the last day of the previous month. */
export function seasonDeadline(month: number, year: number): ISODate {
  return month === 1 ? lastDayOfMonth(year - 1, 12) : lastDayOfMonth(year, month - 1);
}

/** Did a completion on `doneDate` cover the season deadline `deadline`? */
function coversDeadline(doneDate: ISODate, deadline: ISODate): boolean {
  const offset = daysBetween(deadline, doneDate); // negative = done before the deadline
  return offset >= -SEASON_EARLY_DAYS && offset <= SEASON_GRACE_DAYS;
}

function nextSeasonDue(month: number, lastDoneDate: ISODate | null, today: ISODate): ISODate {
  const { year } = parts(today);
  for (let y = year - 1; y <= year + 3; y++) {
    const deadline = seasonDeadline(month, y);
    if (lastDoneDate === null) {
      // Unknown history (e.g. just added the asset): don't call a past season
      // overdue, just aim for the next deadline that hasn't passed.
      if (deadline >= today) return deadline;
      continue;
    }
    // Still relevant (not long past) and not already done for this season?
    if (daysBetween(deadline, today) <= SEASON_GRACE_DAYS && !coversDeadline(lastDoneDate, deadline)) {
      return deadline;
    }
  }
  /* istanbul ignore next -- the loop always finds a deadline within 4 years */
  return seasonDeadline(month, year + 1);
}

// --- Month-window helpers (e.g. "only May–September") ---------------------------------------

function inWindow(month: number, from: number, to: number): boolean {
  return from <= to ? month >= from && month <= to : month >= from || month <= to; // wraps Nov–Feb
}

/** If `date` falls outside the window, move it to the first day of the next window. */
function moveIntoWindow(date: ISODate, from: number, to: number): ISODate {
  const { year, month } = parts(date);
  if (inWindow(month, from, to)) return date;
  return makeDate(month < from ? year : year + 1, from, 1);
}

// --- Next due --------------------------------------------------------------------------------

/**
 * When is the task due next?
 * - Known last done → last done + interval (or the next season deadline).
 * - Unknown → "due soon": today + the lead time, so it shows up for the user to check.
 *   (Season tasks instead aim for the next upcoming deadline.)
 */
export function nextDue(rule: ScheduleRule, last: LastDone, ctx: ScheduleContext): Due {
  const { today, odometerKm } = ctx;

  switch (rule.trigger) {
    case 'season': {
      return { dueDate: nextSeasonDue(rule.season_month!, last.lastDoneDate, today), dueKm: null };
    }

    case 'time': {
      let dueDate = last.lastDoneDate
        ? addDays(last.lastDoneDate, rule.interval_days!)
        : addDays(today, rule.lead_days);
      const from = rule.active_from_month;
      const to = rule.active_to_month;
      if (from && to) {
        dueDate = moveIntoWindow(dueDate, from, to);
        // Missed during last season and we're now out of season: wait for the next one.
        if (dueDate < today && !inWindow(parts(today).month, from, to)) {
          dueDate = moveIntoWindow(today, from, to);
        }
      }
      return { dueDate, dueKm: null };
    }

    case 'mileage': {
      const odometer = odometerKm ?? 0;
      const dueKm =
        last.lastDoneKm !== null
          ? last.lastDoneKm + rule.interval_km!
          : odometer + rule.lead_km;
      // Optional time limit, "whichever comes first".
      let dueDate: ISODate | null = null;
      if (rule.interval_days) {
        if (last.lastDoneDate) dueDate = addDays(last.lastDoneDate, rule.interval_days);
        else if (last.lastDoneKm === null) dueDate = addDays(today, rule.lead_days);
      }
      return { dueDate, dueKm };
    }
  }
}

/** Marking a task done = recalculating from the completion date/km. */
export function nextDueAfterCompletion(
  rule: ScheduleRule,
  done: { date: ISODate; km: number | null },
  ctx: ScheduleContext,
): Due {
  return nextDue(rule, { lastDoneDate: done.date, lastDoneKm: done.km }, ctx);
}

// --- Status ----------------------------------------------------------------------------------

const SEVERITY: Record<TaskStatus, number> = { overdue: 3, due_soon: 2, done: 1, upcoming: 0 };

function worse(a: TaskStatus | null, b: TaskStatus | null): TaskStatus | null {
  if (a === null) return b;
  if (b === null) return a;
  return SEVERITY[a] >= SEVERITY[b] ? a : b;
}

export type TaskState = Due & { lastDoneDate: ISODate | null };

export function taskStatus(rule: ScheduleRule, task: TaskState, ctx: ScheduleContext): TaskStatus {
  let byDate: TaskStatus | null = null;
  if (task.dueDate) {
    const daysLeft = daysBetween(ctx.today, task.dueDate);
    byDate = daysLeft < 0 ? 'overdue' : daysLeft <= rule.lead_days ? 'due_soon' : 'upcoming';
  }

  let byKm: TaskStatus | null = null;
  if (task.dueKm !== null && ctx.odometerKm !== null) {
    const kmLeft = task.dueKm - ctx.odometerKm;
    byKm = kmLeft <= 0 ? 'overdue' : kmLeft <= rule.lead_km ? 'due_soon' : 'upcoming';
  }

  // Whichever comes first: the more urgent of the two wins.
  const status = worse(byDate, byKm) ?? 'upcoming';

  if (
    status === 'upcoming' &&
    task.lastDoneDate &&
    daysBetween(task.lastDoneDate, ctx.today) <= DONE_RECENT_DAYS
  ) {
    return 'done';
  }
  return status;
}

/** Sort order for lists: overdue, due soon, upcoming, then recently done. */
const SORT_RANK: Record<TaskStatus, number> = { overdue: 0, due_soon: 1, upcoming: 2, done: 3 };

/** Sort helper: most urgent first, then the earliest due date. */
export function compareUrgency(
  a: { status: TaskStatus; dueDate: ISODate | null },
  b: { status: TaskStatus; dueDate: ISODate | null },
): number {
  const byRank = SORT_RANK[a.status] - SORT_RANK[b.status];
  if (byRank !== 0) return byRank;
  if (a.dueDate && b.dueDate) return a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0;
  return a.dueDate ? -1 : b.dueDate ? 1 : 0;
}

/** For the dashboard's "this month" card: due in the current calendar month (not overdue). */
export function isDueThisMonth(dueDate: ISODate | null, today: ISODate): boolean {
  if (!dueDate || dueDate < today) return false;
  const a = parts(dueDate);
  const b = parts(today);
  return a.year === b.year && a.month === b.month;
}
