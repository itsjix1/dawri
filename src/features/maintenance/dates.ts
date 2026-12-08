/**
 * Calendar-date helpers for the schedule.
 *
 * Due dates are plain calendar days ("2027-03-31"), not moments in time. We do all
 * maths in UTC on those strings so a time zone can never shift a date by one day.
 */

/** A calendar date as "YYYY-MM-DD" (the format Postgres `date` columns use). */
export type ISODate = string;

const DAY_MS = 86_400_000;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Builds "YYYY-MM-DD" from numbers. `month` is 1–12. Rolls over like Date.UTC. */
export function makeDate(year: number, month: number, day: number): ISODate {
  const d = new Date(Date.UTC(year, month - 1, day));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Splits "YYYY-MM-DD" into numbers (month 1–12). */
export function parts(date: ISODate): { year: number; month: number; day: number } {
  const [year, month, day] = date.split('-').map(Number);
  return { year, month, day };
}

function toDayNumber(date: ISODate): number {
  const { year, month, day } = parts(date);
  return Date.UTC(year, month - 1, day) / DAY_MS;
}

/** Today's date on the phone's own calendar (not UTC). */
export function todayISO(now: Date = new Date()): ISODate {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function addDays(date: ISODate, days: number): ISODate {
  const { year, month, day } = parts(date);
  return makeDate(year, month, day + days);
}

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: ISODate, to: ISODate): number {
  return Math.round(toDayNumber(to) - toDayNumber(from));
}

/** The last day of a month, e.g. lastDayOfMonth(2028, 2) = "2028-02-29". */
export function lastDayOfMonth(year: number, month: number): ISODate {
  return makeDate(year, month + 1, 0); // day 0 of the next month = last day of this one
}

/** ISO dates sort as strings, so these are simple comparisons. */
export function isBefore(a: ISODate, b: ISODate): boolean {
  return a < b;
}

export function minDate(a: ISODate, b: ISODate): ISODate {
  return a < b ? a : b;
}
