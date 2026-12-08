import { EMPTY_FORM, parseWholeNumber, toAssetInput, validateAssetForm } from '../form';

describe('parseWholeNumber', () => {
  it('reads plain, separated and Arabic-Indic digits', () => {
    expect(parseWholeNumber('120000')).toBe(120000);
    expect(parseWholeNumber(' 120,000 ')).toBe(120000);
    expect(parseWholeNumber('١٢٠٬٠٠٠')).toBe(120000);
    expect(parseWholeNumber('۲۰۱۸')).toBe(2018);
  });

  it('rejects empty, negative and non-numeric input', () => {
    expect(parseWholeNumber('')).toBeNull();
    expect(parseWholeNumber('-5')).toBeNull();
    expect(parseWholeNumber('12a')).toBeNull();
  });
});

describe('validateAssetForm', () => {
  const car = { ...EMPTY_FORM, make: 'Toyota', model: 'Corolla', year: '2018', odometerKm: '120000' };

  it('accepts a complete car and any home', () => {
    expect(validateAssetForm('car', car, 2026)).toEqual({});
    expect(validateAssetForm('home', EMPTY_FORM, 2026)).toEqual({});
  });

  it('flags missing or impossible car fields', () => {
    expect(validateAssetForm('car', { ...EMPTY_FORM }, 2026)).toEqual({
      make: 'assets.errors.makeRequired',
      model: 'assets.errors.modelRequired',
      year: 'assets.errors.yearInvalid',
      odometerKm: 'assets.errors.odometerInvalid',
    });
    expect(validateAssetForm('car', { ...car, year: '1979' }, 2026).year).toBeDefined();
    expect(validateAssetForm('car', { ...car, year: '2027' }, 2026).year).toBeUndefined(); // next year's model
    expect(validateAssetForm('car', { ...car, year: '2028' }, 2026).year).toBeDefined();
    expect(validateAssetForm('car', { ...car, odometerKm: '0' }, 2026).odometerKm).toBeUndefined();
  });
});

describe('toAssetInput', () => {
  it('names a car after its make and model when no name is given', () => {
    const input = toAssetInput(
      'car',
      { ...EMPTY_FORM, make: ' Kia ', model: 'Sportage', year: '٢٠٢٠', odometerKm: '45,000' },
      'My home',
    );
    expect(input).toEqual({
      type: 'car',
      name: 'Kia Sportage',
      details: { make: 'Kia', model: 'Sportage', year: 2020, odometer_km: 45000 },
    });
  });

  it('uses the default home name and maps the home fields', () => {
    expect(toAssetInput('home', { ...EMPTY_FORM, hasRoFilter: true }, 'My home')).toEqual({
      type: 'home',
      name: 'My home',
      details: { ac_split_units: 2, water_heater_type: 'electric', has_water_tank: true, has_ro_filter: true },
    });
  });
});
