import {
  applicableTemplates,
  buildInitialTasks,
  conditionMet,
  estimatedCost,
  lastDoneFromAnswer,
  planTaskSync,
  type HomeFeatures,
} from '../generate';
import { oilChange, seasonBeforeApril, template } from './fixtures';

const house: HomeFeatures = {
  ac_split_units: 3,
  water_heater_type: 'gas',
  has_water_tank: true,
  has_ro_filter: false,
};

describe('conditions', () => {
  it('checks each home feature', () => {
    expect(conditionMet(null, null)).toBe(true);
    expect(conditionMet('has_ac', house)).toBe(true);
    expect(conditionMet('has_ac', { ...house, ac_split_units: 0 })).toBe(false);
    expect(conditionMet('has_water_heater', { ...house, water_heater_type: 'none' })).toBe(false);
    expect(conditionMet('has_water_heater', { ...house, water_heater_type: 'solar' })).toBe(true);
    expect(conditionMet('has_gas_heater', house)).toBe(true);
    expect(conditionMet('has_gas_heater', { ...house, water_heater_type: 'electric' })).toBe(false);
    expect(conditionMet('has_water_tank', house)).toBe(true);
    expect(conditionMet('has_ro_filter', house)).toBe(false);
    expect(conditionMet('has_ac', null)).toBe(false); // a car has no AC units in this sense
  });

  it('keeps active templates for the asset type whose condition is met, in order', () => {
    const list = [
      template({ id: 'ro', condition_key: 'has_ro_filter', sort_order: 1 }),
      template({ id: 'ac', condition_key: 'has_ac', sort_order: 3 }),
      template({ id: 'roof', sort_order: 2 }),
      template({ id: 'old', is_active: false }),
      template({ id: 'oil', asset_type: 'car' }),
    ];
    expect(applicableTemplates(list, 'home', house).map((t) => t.id)).toEqual(['roof', 'ac']);
    expect(applicableTemplates(list, 'car', null).map((t) => t.id)).toEqual(['oil']);
  });
});

describe('"when did you last do it?" answers', () => {
  it('unknown means no history', () => {
    expect(lastDoneFromAnswer('unknown', '2026-12-08', 50000)).toEqual({
      lastDoneDate: null,
      lastDoneKm: null,
    });
  });

  it('turns an answer into an approximate date, and estimates km for cars', () => {
    expect(lastDoneFromAnswer('this_month', '2026-12-08', 50000)).toEqual({
      lastDoneDate: '2026-11-23',
      lastDoneKm: 50000 - 15 * 45,
    });
    expect(lastDoneFromAnswer('three_to_six_months', '2026-12-08', null).lastDoneKm).toBeNull();
  });

  it('never estimates a negative odometer reading', () => {
    expect(lastDoneFromAnswer('over_a_year', '2026-12-08', 1000).lastDoneKm).toBe(0);
  });
});

describe('building tasks', () => {
  it('builds one task per template; unknown time/km tasks are due soon, seasons follow the calendar', () => {
    const tasks = buildInitialTasks([seasonBeforeApril, oilChange], {}, '2026-12-08', 80000);
    expect(tasks).toEqual([
      {
        template_id: 'season_apr',
        last_done_date: null,
        last_done_km: null,
        next_due_date: '2027-03-31',
        next_due_km: null,
      },
      {
        template_id: 'oil',
        last_done_date: null,
        last_done_km: null,
        next_due_date: '2026-12-22',
        next_due_km: 80500,
      },
    ]);
  });

  it('uses the answers it was given', () => {
    const [oil] = buildInitialTasks([oilChange], { oil: 'one_to_three_months' }, '2026-12-08', 80000);
    expect(oil.last_done_date).toBe('2026-10-09');
    expect(oil.last_done_km).toBe(80000 - 60 * 45);
    expect(oil.next_due_km).toBe(80000 - 60 * 45 + 5000);
    expect(oil.next_due_date).toBe('2027-04-07');
  });

  it('plans which tasks to add and remove after an edit', () => {
    const plan = planTaskSync(
      [template({ id: 'roof' }), template({ id: 'ro' })],
      [
        { id: 'task-1', template_id: 'roof' },
        { id: 'task-2', template_id: 'ac' },
      ],
      '2026-12-08',
      null,
    );
    expect(plan.toInsert.map((t) => t.template_id)).toEqual(['ro']);
    expect(plan.toDeleteIds).toEqual(['task-2']);
  });
});

describe('estimated cost', () => {
  it('multiplies per-unit costs by the number of AC units', () => {
    const t = { cost_min_iqd: 15000, cost_max_iqd: 25000, per_unit: true };
    expect(estimatedCost(t, house)).toEqual({ min: 45000, max: 75000 });
    expect(estimatedCost(t, { ac_split_units: 0 })).toEqual({ min: 15000, max: 25000 });
    expect(estimatedCost({ ...t, per_unit: false }, house)).toEqual({ min: 15000, max: 25000 });
  });
});
