import {
  compareUrgency,
  isDueThisMonth,
  nextDue,
  nextDueAfterCompletion,
  seasonDeadline,
  taskStatus,
} from '../schedule';
import { brakes, monthlyMayToSep, oilChange, seasonBeforeApril, template } from './fixtures';

const unknown = { lastDoneDate: null, lastDoneKm: null };
const home = (today: string) => ({ today, odometerKm: null });

describe('season tasks ("do it before April")', () => {
  it('has its deadline on the last day of the previous month', () => {
    expect(seasonDeadline(4, 2027)).toBe('2027-03-31');
    expect(seasonDeadline(3, 2028)).toBe('2028-02-29'); // leap year
    expect(seasonDeadline(1, 2027)).toBe('2026-12-31'); // "before January"
  });

  it('with unknown history, aims for the next deadline that has not passed', () => {
    expect(nextDue(seasonBeforeApril, unknown, home('2026-12-08')).dueDate).toBe('2027-03-31');
    expect(nextDue(seasonBeforeApril, unknown, home('2027-03-31')).dueDate).toBe('2027-03-31');
    expect(nextDue(seasonBeforeApril, unknown, home('2027-04-01')).dueDate).toBe('2028-03-31');
  });

  it('done before this season moves to next year', () => {
    const last = { lastDoneDate: '2026-03-10', lastDoneKm: null };
    expect(nextDue(seasonBeforeApril, last, home('2026-12-08')).dueDate).toBe('2027-03-31');
  });

  it('counts a completion a few months early for the coming deadline', () => {
    const last = { lastDoneDate: '2026-11-01', lastDoneKm: null }; // 150 days early
    expect(nextDue(seasonBeforeApril, last, home('2026-11-02')).dueDate).toBe('2028-03-31');
  });

  it('counts a late completion (within the grace period) for that season', () => {
    const last = { lastDoneDate: '2026-05-15', lastDoneKm: null }; // 45 days late
    expect(nextDue(seasonBeforeApril, last, home('2026-05-16')).dueDate).toBe('2027-03-31');
  });

  it('stays overdue shortly after a missed deadline', () => {
    const last = { lastDoneDate: '2025-03-10', lastDoneKm: null };
    const due = nextDue(seasonBeforeApril, last, home('2026-04-15'));
    expect(due.dueDate).toBe('2026-03-31');
    expect(taskStatus(seasonBeforeApril, { ...due, lastDoneDate: last.lastDoneDate }, home('2026-04-15'))).toBe(
      'overdue',
    );
  });

  it('gives up on a long-missed season and waits for next year', () => {
    const last = { lastDoneDate: '2025-03-10', lastDoneKm: null };
    expect(nextDue(seasonBeforeApril, last, home('2026-07-01')).dueDate).toBe('2027-03-31');
  });

  it('a very late completion does not cover next year', () => {
    const last = { lastDoneDate: '2026-06-15', lastDoneKm: null }; // 76 days late
    expect(nextDue(seasonBeforeApril, last, home('2026-06-16')).dueDate).toBe('2027-03-31');
  });
});

describe('time tasks', () => {
  const every180 = template({ interval_days: 180, lead_days: 14 });

  it('is due interval days after it was last done', () => {
    const last = { lastDoneDate: '2026-06-01', lastDoneKm: null };
    expect(nextDue(every180, last, home('2026-06-02')).dueDate).toBe('2026-11-28');
  });

  it('with unknown history is due soon (today + lead time)', () => {
    const due = nextDue(every180, unknown, home('2026-12-08'));
    expect(due.dueDate).toBe('2026-12-22');
    expect(taskStatus(every180, { ...due, lastDoneDate: null }, home('2026-12-08'))).toBe('due_soon');
  });

  describe('with a May–September window', () => {
    it('moves a due date that falls after September to next May', () => {
      const last = { lastDoneDate: '2026-09-20', lastDoneKm: null };
      expect(nextDue(monthlyMayToSep, last, home('2026-09-21')).dueDate).toBe('2027-05-01');
    });

    it('with unknown history in winter, starts next May', () => {
      expect(nextDue(monthlyMayToSep, unknown, home('2026-12-08')).dueDate).toBe('2027-05-01');
    });

    it('with unknown history in season, is due soon', () => {
      expect(nextDue(monthlyMayToSep, unknown, home('2026-06-10')).dueDate).toBe('2026-06-15');
    });

    it('stays overdue during the season', () => {
      const last = { lastDoneDate: '2026-06-01', lastDoneKm: null };
      expect(nextDue(monthlyMayToSep, last, home('2026-08-15')).dueDate).toBe('2026-07-01');
    });

    it('forgets a missed summer task once the season is over', () => {
      const last = { lastDoneDate: '2026-06-01', lastDoneKm: null };
      expect(nextDue(monthlyMayToSep, last, home('2026-12-08')).dueDate).toBe('2027-05-01');
    });
  });

  it('supports windows that wrap around New Year (November–February)', () => {
    const winter = template({ interval_days: 30, active_from_month: 11, active_to_month: 2 });
    expect(nextDue(winter, { lastDoneDate: '2027-02-20', lastDoneKm: null }, home('2027-02-21')).dueDate).toBe(
      '2027-11-01',
    );
    expect(nextDue(winter, { lastDoneDate: '2026-11-20', lastDoneKm: null }, home('2026-11-21')).dueDate).toBe(
      '2026-12-20',
    );
  });
});

describe('mileage tasks', () => {
  const car = (today: string, odometerKm: number) => ({ today, odometerKm });

  it('is due interval km after it was last done, or after N days (whichever first)', () => {
    const due = nextDue(oilChange, { lastDoneDate: '2026-06-01', lastDoneKm: 100000 }, car('2026-06-02', 100100));
    expect(due).toEqual({ dueKm: 105000, dueDate: '2026-11-28' });
  });

  it('with unknown history is due soon by km and by date', () => {
    const due = nextDue(oilChange, unknown, car('2026-12-08', 80000));
    expect(due).toEqual({ dueKm: 80500, dueDate: '2026-12-22' });
    expect(taskStatus(oilChange, { ...due, lastDoneDate: null }, car('2026-12-08', 80000))).toBe('due_soon');
  });

  it('has no date limit when only the km is known', () => {
    const due = nextDue(oilChange, { lastDoneDate: null, lastDoneKm: 78000 }, car('2026-12-08', 80000));
    expect(due).toEqual({ dueKm: 83000, dueDate: null });
  });

  it('has no due date for km-only templates', () => {
    const due = nextDue(brakes, { lastDoneDate: '2026-01-01', lastDoneKm: 50000 }, car('2026-12-08', 55000));
    expect(due).toEqual({ dueKm: 60000, dueDate: null });
  });

  it('recalculates from the completion when marked done', () => {
    const due = nextDueAfterCompletion(oilChange, { date: '2026-12-08', km: 81000 }, car('2026-12-08', 81000));
    expect(due).toEqual({ dueKm: 86000, dueDate: '2027-06-06' });
  });
});

describe('status', () => {
  const every180 = template({ interval_days: 180, lead_days: 14 });
  const at = (dueDate: string | null, lastDoneDate: string | null = null) => ({
    dueDate,
    dueKm: null,
    lastDoneDate,
  });

  it('uses the lead time for "due soon", inclusive', () => {
    const ctx = home('2026-12-08');
    expect(taskStatus(every180, at('2026-12-07'), ctx)).toBe('overdue');
    expect(taskStatus(every180, at('2026-12-08'), ctx)).toBe('due_soon'); // due today
    expect(taskStatus(every180, at('2026-12-22'), ctx)).toBe('due_soon'); // exactly 14 days
    expect(taskStatus(every180, at('2026-12-23'), ctx)).toBe('upcoming');
  });

  it('uses the km lead for mileage tasks', () => {
    const task = (dueKm: number) => ({ dueDate: null, dueKm, lastDoneDate: null });
    const ctx = { today: '2026-12-08', odometerKm: 80000 };
    expect(taskStatus(brakes, task(80000), ctx)).toBe('overdue'); // reached
    expect(taskStatus(brakes, task(81000), ctx)).toBe('due_soon'); // exactly 1,000 km left
    expect(taskStatus(brakes, task(81001), ctx)).toBe('upcoming');
  });

  it('whichever comes first: the more urgent of date and km wins', () => {
    const ctx = { today: '2026-12-08', odometerKm: 80000 };
    expect(taskStatus(oilChange, { dueDate: '2027-05-01', dueKm: 79900, lastDoneDate: null }, ctx)).toBe(
      'overdue',
    );
    expect(taskStatus(oilChange, { dueDate: '2026-12-01', dueKm: 90000, lastDoneDate: null }, ctx)).toBe(
      'overdue',
    );
    expect(taskStatus(oilChange, { dueDate: '2027-05-01', dueKm: 80400, lastDoneDate: null }, ctx)).toBe(
      'due_soon',
    );
  });

  it('ignores km when the odometer is unknown', () => {
    expect(taskStatus(brakes, { dueDate: null, dueKm: 10, lastDoneDate: null }, home('2026-12-08'))).toBe(
      'upcoming',
    );
  });

  it('shows "done" for a recent completion, unless already due again', () => {
    const ctx = home('2026-12-08');
    expect(taskStatus(every180, at('2027-06-01', '2026-12-05'), ctx)).toBe('done');
    expect(taskStatus(every180, at('2027-06-01', '2026-11-20'), ctx)).toBe('upcoming'); // 18 days ago
    expect(taskStatus(every180, at('2026-12-10', '2026-12-05'), ctx)).toBe('due_soon');
  });
});

describe('helpers', () => {
  it('sorts most urgent first, then by date, done last', () => {
    const list = [
      { status: 'done' as const, dueDate: '2027-01-01' },
      { status: 'upcoming' as const, dueDate: '2027-03-01' },
      { status: 'upcoming' as const, dueDate: '2027-02-01' },
      { status: 'overdue' as const, dueDate: '2026-11-01' },
      { status: 'due_soon' as const, dueDate: null },
    ];
    expect([...list].sort(compareUrgency).map((t) => `${t.status}:${t.dueDate}`)).toEqual([
      'overdue:2026-11-01',
      'due_soon:null',
      'upcoming:2027-02-01',
      'upcoming:2027-03-01',
      'done:2027-01-01',
    ]);
  });

  it('knows what is due this calendar month', () => {
    expect(isDueThisMonth('2026-12-31', '2026-12-08')).toBe(true);
    expect(isDueThisMonth('2026-12-08', '2026-12-08')).toBe(true);
    expect(isDueThisMonth('2026-12-07', '2026-12-08')).toBe(false); // overdue, counted elsewhere
    expect(isDueThisMonth('2027-01-01', '2026-12-08')).toBe(false);
    expect(isDueThisMonth(null, '2026-12-08')).toBe(false);
  });
});
