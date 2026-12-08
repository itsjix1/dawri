import { barHeights, monthlyTotals, spendingSummary, yearTotal } from '../spending';

const logs = [
  { performed_at: '2026-01-15', cost_iqd: 25000 },
  { performed_at: '2026-01-31', cost_iqd: 10000 },
  { performed_at: '2026-07-01', cost_iqd: null }, // no cost given
  { performed_at: '2026-12-08', cost_iqd: 50000 },
  { performed_at: '2025-12-31', cost_iqd: 40000 }, // last year
  { performed_at: '2024-06-01', cost_iqd: 99000 }, // older
];

describe('yearTotal', () => {
  it('adds the costs of one calendar year, ignoring missing costs', () => {
    expect(yearTotal(logs, 2026)).toBe(85000);
    expect(yearTotal(logs, 2025)).toBe(40000);
    expect(yearTotal(logs, 2023)).toBe(0);
    expect(yearTotal([], 2026)).toBe(0);
  });
});

describe('monthlyTotals', () => {
  it('puts each cost in its month, including month edges', () => {
    const months = monthlyTotals(logs, 2026);
    expect(months).toHaveLength(12);
    expect(months[0]).toBe(35000); // 15 + 31 January
    expect(months[6]).toBe(0); // July record had no cost
    expect(months[11]).toBe(50000);
    expect(months.reduce((a, b) => a + b, 0)).toBe(yearTotal(logs, 2026));
  });
});

describe('spendingSummary', () => {
  it('uses the year of "today"', () => {
    expect(spendingSummary(logs, '2026-12-08')).toEqual({
      thisYear: 85000,
      lastYear: 40000,
      months: [35000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 50000],
      costedCount: 3,
    });
  });

  it('starts from zero on 1 January', () => {
    const summary = spendingSummary(logs, '2027-01-01');
    expect(summary.thisYear).toBe(0);
    expect(summary.lastYear).toBe(85000);
    expect(summary.costedCount).toBe(0);
  });
});

describe('barHeights', () => {
  it('scales to the biggest month', () => {
    expect(barHeights([0, 50, 100])).toEqual([0, 0.5, 1]);
  });
  it('is all zero when nothing was spent', () => {
    expect(barHeights([0, 0, 0])).toEqual([0, 0, 0]);
  });
});
