import { emptyLogForm, validateLogForm, type LogFormRules } from '../form';

const today = '2026-12-08';
const home: LogFormRules = { needsTitle: false, isCar: false, kmRequired: false, today };
const car: LogFormRules = { needsTitle: false, isCar: true, kmRequired: true, today };

describe('validateLogForm', () => {
  it('accepts an empty optional cost and notes', () => {
    const { input, errors } = validateLogForm(emptyLogForm(today, null), home);
    expect(errors).toEqual({});
    expect(input).toEqual({
      title: null,
      performedAt: today,
      km: null,
      costIqd: null,
      performedBy: 'self',
      notes: null,
    });
  });

  it('reads costs with separators and Arabic digits', () => {
    const form = { ...emptyLogForm(today, null), costText: '٣٥٬٠٠٠' };
    expect(validateLogForm(form, home).input?.costIqd).toBe(35000);
    expect(validateLogForm({ ...form, costText: '35,000' }, home).input?.costIqd).toBe(35000);
  });

  it('rejects a bad cost, a future date and a missing title', () => {
    const form = { ...emptyLogForm(today, null), costText: 'abc', date: '2026-12-09' };
    const { errors, input } = validateLogForm(form, { ...home, needsTitle: true });
    expect(input).toBeNull();
    expect(errors).toEqual({
      cost: 'history.errors.costInvalid',
      date: 'history.errors.dateFuture',
      title: 'history.errors.titleRequired',
    });
  });

  it('needs km for mileage tasks, prefilled from the odometer', () => {
    expect(validateLogForm(emptyLogForm(today, 120000), car).input?.km).toBe(120000);
    const { errors } = validateLogForm({ ...emptyLogForm(today, null), kmText: '' }, car);
    expect(errors.km).toBe('history.errors.kmInvalid');
  });

  it('ignores km for homes and allows empty km for car repairs', () => {
    const form = { ...emptyLogForm(today, null), kmText: '500' };
    expect(validateLogForm(form, home).input?.km).toBeNull();
    expect(validateLogForm({ ...form, kmText: '' }, { ...car, kmRequired: false }).input?.km).toBeNull();
  });

  it('trims the title and notes', () => {
    const form = { ...emptyLogForm(today, null), title: '  New tyres ', notes: '  ' };
    const { input } = validateLogForm(form, { ...home, needsTitle: true });
    expect(input?.title).toBe('New tyres');
    expect(input?.notes).toBeNull();
  });
});
