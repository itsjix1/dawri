import type { MaintenanceTemplate } from '@/features/maintenance/types';

import {
  checkReason,
  checkServiceForm,
  checkTechnicianForm,
  checkTemplateForm,
  parseAmount,
  serviceFormFrom,
  splitAreas,
  templateFormFrom,
} from '../forms';

describe('parseAmount', () => {
  it('reads Arabic digits and separators', () => {
    expect(parseAmount('15,000')).toBe(15000);
    expect(parseAmount('١٥٬٠٠٠')).toBe(15000);
    expect(parseAmount(' 15 000 ')).toBe(15000);
    expect(parseAmount('15k')).toBeNull();
    expect(parseAmount('')).toBeNull();
  });
});

describe('checkServiceForm', () => {
  const valid = {
    ...serviceFormFrom(null),
    code: 'Sofa_Clean',
    titleAr: 'تنظيف قنفات',
    titleEn: 'Sofa cleaning',
    descriptionAr: 'غسل وتعقيم القنفات',
    descriptionEn: 'Wash and disinfect sofas',
    priceText: '25,000',
    perUnit: true,
  };
  it('returns clean values', () => {
    const { values, errors } = checkServiceForm(valid);
    expect(errors).toEqual({});
    expect(values).toMatchObject({ code: 'sofa_clean', price_iqd: 25000, per_unit: true, duration_minutes: 60 });
  });
  it('per unit only applies to homes (AC units)', () => {
    expect(checkServiceForm({ ...valid, assetType: 'car' }).values?.per_unit).toBe(false);
  });
  it('estimated services need a maximum at least the minimum', () => {
    const est = { ...valid, pricingType: 'estimated' as const, priceText: '20000' };
    expect(checkServiceForm({ ...est, priceMaxText: '150,000' }).values).toMatchObject({
      pricing_type: 'estimated',
      price_iqd: 20000,
      price_max_iqd: 150000,
    });
    expect(checkServiceForm({ ...est, priceMaxText: '10000' }).errors.priceMax).toBe('admin.errors.priceMax');
    expect(checkServiceForm({ ...est, priceMaxText: '' }).errors.priceMax).toBe('admin.errors.priceMax');
    // Fixed services never keep a maximum.
    expect(checkServiceForm({ ...valid, priceMaxText: '99999' }).values?.price_max_iqd).toBeNull();
  });
  it('rejects bad codes, prices and durations', () => {
    const { values, errors } = checkServiceForm({ ...valid, code: 'a b', priceText: '500', durationText: '5' });
    expect(values).toBeNull();
    expect(Object.keys(errors).sort()).toEqual(['code', 'duration', 'price']);
  });
});

describe('technicians', () => {
  const base = {
    fullName: 'Ali Hassan',
    phone: '٠٧٧٠١٢٣٤٥٦٧',
    specialties: ['home' as const],
    cities: ['baghdad'],
    areasText: 'Karrada، Mansour, karrada,  ',
    isVerified: true,
    isActive: true,
  };
  it('splits and de-duplicates areas', () => {
    expect(splitAreas('Karrada، Mansour, karrada,\nZayouna')).toEqual(['Karrada', 'Mansour', 'Zayouna']);
  });
  it('cleans the values', () => {
    expect(checkTechnicianForm(base).values).toMatchObject({ phone: '07701234567', areas: ['Karrada', 'Mansour'] });
  });
  it('an active, verified technician needs a specialty and a city', () => {
    expect(checkTechnicianForm({ ...base, specialties: [], cities: [] }).errors).toEqual({
      specialties: 'admin.errors.specialties',
      cities: 'admin.errors.cities',
    });
    expect(checkTechnicianForm({ ...base, specialties: [], cities: [], isActive: false }).errors).toEqual({});
  });
});

describe('checkTemplateForm', () => {
  const template: MaintenanceTemplate = {
    id: 't',
    code: 'car_oil_change',
    asset_type: 'car',
    title_ar: 'تبديل دهن',
    title_en: 'Oil change',
    description_ar: 'تبديل دهن المحرك',
    description_en: 'Change engine oil',
    why_ar: 'يحمي المحرك',
    why_en: 'Protects the engine',
    trigger: 'mileage',
    interval_days: 180,
    interval_km: 5000,
    season_month: null,
    active_from_month: null,
    active_to_month: null,
    lead_days: 14,
    lead_km: 500,
    cost_min_iqd: 25000,
    cost_max_iqd: 45000,
    per_unit: false,
    condition_key: null,
    ask_last_done: true,
    sort_order: 1,
    is_active: true,
  };
  it('keeps the fields that match the trigger', () => {
    const { values } = checkTemplateForm({ ...templateFormFrom(template), intervalKmText: '7,500' }, 'mileage');
    expect(values).toMatchObject({ interval_km: 7500, interval_days: 180, season_month: null });
    const noDays = checkTemplateForm({ ...templateFormFrom(template), intervalDaysText: '' }, 'mileage');
    expect(noDays.values?.interval_days).toBeNull();
  });
  it('drops km for time tasks and needs a month for season tasks', () => {
    expect(checkTemplateForm(templateFormFrom(template), 'time').values).toMatchObject({ interval_days: 180, interval_km: null });
    expect(checkTemplateForm({ ...templateFormFrom(template), seasonMonth: null }, 'season').errors.seasonMonth).toBe(
      'admin.errors.seasonMonth',
    );
  });
  it('checks the cost range', () => {
    const { errors } = checkTemplateForm({ ...templateFormFrom(template), costMaxText: '1000' }, 'mileage');
    expect(errors).toEqual({ costMax: 'admin.errors.costRange' });
  });
});

describe('checkReason', () => {
  it('needs a few words', () => {
    expect(checkReason('  ')).toBe('admin.errors.reason');
    expect(checkReason('Customer asked')).toBeNull();
  });
});
