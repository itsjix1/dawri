import { countByStatus, groupByStatus, sortByUrgency, withStatus } from '../task-view';
import { brakes, template } from './fixtures';

const every180 = template({ interval_days: 180, lead_days: 14 });

describe('task view', () => {
  it('adds status and days left for a home task', () => {
    const task = withStatus(
      { next_due_date: '2026-12-10', next_due_km: null, last_done_date: null, template: every180, asset: { car_details: null } },
      '2026-12-08',
    );
    expect(task).toMatchObject({ status: 'due_soon', daysLeft: 2, kmLeft: null });
  });

  it('uses the car odometer for km left', () => {
    const task = withStatus(
      {
        next_due_date: null,
        next_due_km: 79000,
        last_done_date: null,
        template: brakes,
        asset: { car_details: { odometer_km: 80000 } },
      },
      '2026-12-08',
    );
    expect(task).toMatchObject({ status: 'overdue', daysLeft: null, kmLeft: -1000 });
  });

  it('counts, groups and sorts by status', () => {
    const tasks = [
      { id: 'a', status: 'upcoming' as const, next_due_date: '2027-05-01' },
      { id: 'b', status: 'overdue' as const, next_due_date: '2026-10-01' },
      { id: 'c', status: 'upcoming' as const, next_due_date: '2027-01-01' },
    ];
    expect(countByStatus(tasks)).toEqual({ overdue: 1, due_soon: 0, upcoming: 2, done: 0 });
    expect(groupByStatus(tasks).upcoming.map((t) => t.id)).toEqual(['a', 'c']);
    expect(sortByUrgency(tasks).map((t) => t.id)).toEqual(['b', 'c', 'a']);
  });
});
