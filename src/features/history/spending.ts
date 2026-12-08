/**
 * Spending summaries from history records, as pure functions ("today" is passed in).
 * Unit tests: ./__tests__/spending-test.ts
 */
import { parts, type ISODate } from '@/features/maintenance/dates';

type Costed = { performed_at: ISODate; cost_iqd: number | null };

export type SpendingSummary = {
  thisYear: number;
  lastYear: number;
  /** Totals for January … December of this year (index 0 = January). */
  months: number[];
  /** How many records of this year have a cost. */
  costedCount: number;
};

/** Total spent in a calendar year (records without a cost count as 0). */
export function yearTotal(logs: Costed[], year: number): number {
  return logs.reduce((sum, log) => (parts(log.performed_at).year === year ? sum + (log.cost_iqd ?? 0) : sum), 0);
}

/** Twelve monthly totals for a year. */
export function monthlyTotals(logs: Costed[], year: number): number[] {
  const months = Array.from({ length: 12 }, () => 0);
  for (const log of logs) {
    const { year: y, month } = parts(log.performed_at);
    if (y === year) months[month - 1] += log.cost_iqd ?? 0;
  }
  return months;
}

export function spendingSummary(logs: Costed[], today: ISODate): SpendingSummary {
  const { year } = parts(today);
  return {
    thisYear: yearTotal(logs, year),
    lastYear: yearTotal(logs, year - 1),
    months: monthlyTotals(logs, year),
    costedCount: logs.filter((l) => parts(l.performed_at).year === year && l.cost_iqd !== null).length,
  };
}

/** Bar heights from 0 to 1 relative to the biggest month (all 0 when nothing was spent). */
export function barHeights(months: number[]): number[] {
  const max = Math.max(0, ...months);
  return months.map((m) => (max === 0 ? 0 : m / max));
}
