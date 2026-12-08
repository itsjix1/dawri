import { baghdadTime, MAX_REMINDERS, planReminders, type ReminderTask } from '../plan';

// 9 Dec 2026, 12:00 Baghdad (09:00 UTC)
const now = Date.UTC(2026, 11, 9, 9, 0);
const today = '2026-12-09';

const task = (id: string, due: string | null, lead = 7): ReminderTask => ({
  id,
  asset_id: 'home',
  next_due_date: due,
  lead_days: lead,
});

describe('baghdadTime', () => {
  it('is 10:00 in Baghdad = 07:00 UTC', () => {
    expect(new Date(baghdadTime('2026-12-20')).toISOString()).toBe('2026-12-20T07:00:00.000Z');
  });
});

describe('planReminders', () => {
  it('schedules "due soon" (due − lead days) and "due today"', () => {
    const plan = planReminders([task('a', '2026-12-20', 7)], [], now, today);
    expect(plan.map((r) => [r.id, new Date(r.at).toISOString(), r.url])).toEqual([
      ['task:a:lead', '2026-12-13T07:00:00.000Z', '/task/a'],
      ['task:a:due', '2026-12-20T07:00:00.000Z', '/task/a'],
    ]);
  });

  it('skips times that have passed (today 10:00 is already past at 12:00)', () => {
    const plan = planReminders([task('a', '2026-12-09', 3), task('b', '2026-12-12', 3)], [], now, today);
    expect(plan.map((r) => r.id)).toEqual(['task:b:due']); // b's lead = 9 Dec 10:00, passed
  });

  it('has no "due soon" when the lead time is 0, and nothing without a due date', () => {
    const plan = planReminders([task('a', '2027-01-10', 0), task('km-only', null)], [], now, today);
    expect(plan.map((r) => r.id)).toEqual(['task:a:due']);
  });

  it('adds odometer reminders on the 1st of the next 3 months, across the new year', () => {
    const plan = planReminders([], ['car1'], now, today);
    expect(plan.map((r) => r.id)).toEqual([
      'odometer:car1:2027-01',
      'odometer:car1:2027-02',
      'odometer:car1:2027-03',
    ]);
    expect(plan[0].url).toBe('/asset/car1/odometer');
    expect(new Date(plan[0].at).toISOString()).toBe('2027-01-01T07:00:00.000Z');
  });

  it('sorts by time and keeps at most MAX_REMINDERS', () => {
    const many = Array.from({ length: 50 }, (_, i) => task(`t${i}`, `2027-0${(i % 9) + 1}-15`, 5));
    const plan = planReminders(many, ['car1'], now, today);
    expect(plan).toHaveLength(MAX_REMINDERS);
    for (let i = 1; i < plan.length; i++) expect(plan[i].at).toBeGreaterThanOrEqual(plan[i - 1].at);
  });
});
