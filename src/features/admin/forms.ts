/**
 * Admin forms as pure functions: what the admin typed → checked values to save.
 * The limits mirror the database checks. Unit tests: ./__tests__/forms-test.ts
 */
import { parseWholeNumber } from '@/features/assets/form';
import type { PricingType } from '@/features/bookings/types';
import type { AssetType, MaintenanceTemplate, TaskTrigger } from '@/features/maintenance/types';

import type { AdminService, AdminTechnician } from './types';

type Errors<K extends string> = Partial<Record<K, string>>;
export type Checked<T, K extends string> = { values: T | null; errors: Errors<K> };

/** Turns a messy number ("15,000", "١٥٠٠٠", " 15000 ") into an integer, or null. */
export function parseAmount(text: string): number | null {
  return parseWholeNumber(text.replace(/[,،٬\s]/g, ''));
}

const textOk = (s: string, min: number, max: number) => s.trim().length >= min && s.trim().length <= max;

// ------------------------------------------------------------------------------------------
// Services
// ------------------------------------------------------------------------------------------
export type ServiceForm = {
  code: string;
  assetType: AssetType;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  pricingType: PricingType;
  priceText: string;
  priceMaxText: string;
  perUnit: boolean;
  durationText: string;
  sortText: string;
  isActive: boolean;
  templateIds: string[];
};
type ServiceField =
  | 'code'
  | 'titleAr'
  | 'titleEn'
  | 'descriptionAr'
  | 'descriptionEn'
  | 'price'
  | 'priceMax'
  | 'duration'
  | 'sort';
export type ServiceValues = Omit<AdminService, 'id'>;

export function serviceFormFrom(s: AdminService | null): ServiceForm {
  return {
    code: s?.code ?? '',
    assetType: s?.asset_type ?? 'home',
    titleAr: s?.title_ar ?? '',
    titleEn: s?.title_en ?? '',
    descriptionAr: s?.description_ar ?? '',
    descriptionEn: s?.description_en ?? '',
    pricingType: s?.pricing_type ?? 'fixed',
    priceText: s ? String(s.price_iqd) : '',
    priceMaxText: s?.price_max_iqd ? String(s.price_max_iqd) : '',
    perUnit: s?.per_unit ?? false,
    durationText: s ? String(s.duration_minutes) : '60',
    sortText: s ? String(s.sort_order) : '100',
    isActive: s?.is_active ?? true,
    templateIds: s?.template_ids ?? [],
  };
}

export function checkServiceForm(f: ServiceForm): Checked<ServiceValues, ServiceField> {
  const errors: Errors<ServiceField> = {};
  const code = f.code.trim().toLowerCase();
  const price = parseAmount(f.priceText);
  const priceMax = f.pricingType === 'estimated' ? parseAmount(f.priceMaxText) : null;
  const duration = parseAmount(f.durationText);
  const sort = parseAmount(f.sortText) ?? 0;
  if (!/^[a-z0-9_]{3,40}$/.test(code)) errors.code = 'admin.errors.code';
  if (!textOk(f.titleAr, 2, 100)) errors.titleAr = 'admin.errors.title';
  if (!textOk(f.titleEn, 2, 100)) errors.titleEn = 'admin.errors.title';
  if (!textOk(f.descriptionAr, 5, 500)) errors.descriptionAr = 'admin.errors.description';
  if (!textOk(f.descriptionEn, 5, 500)) errors.descriptionEn = 'admin.errors.description';
  if (price === null || price < 1000 || price > 100_000_000) errors.price = 'admin.errors.price';
  // Estimated: the maximum must be at least the minimum (same check as the database).
  if (f.pricingType === 'estimated' && (priceMax === null || priceMax > 100_000_000 || (price !== null && priceMax < price))) {
    errors.priceMax = 'admin.errors.priceMax';
  }
  if (duration === null || duration < 15 || duration > 600) errors.duration = 'admin.errors.duration';
  if (sort > 10_000) errors.sort = 'admin.errors.sort';
  if (Object.keys(errors).length > 0) return { values: null, errors };
  return {
    errors,
    values: {
      code,
      asset_type: f.assetType,
      title_ar: f.titleAr.trim(),
      title_en: f.titleEn.trim(),
      description_ar: f.descriptionAr.trim(),
      description_en: f.descriptionEn.trim(),
      pricing_type: f.pricingType,
      price_iqd: price!,
      price_max_iqd: priceMax,
      per_unit: f.assetType === 'home' && f.perUnit,
      duration_minutes: duration!,
      sort_order: sort,
      is_active: f.isActive,
      template_ids: f.templateIds,
    },
  };
}

// ------------------------------------------------------------------------------------------
// Technicians
// ------------------------------------------------------------------------------------------
export type TechnicianForm = {
  fullName: string;
  phone: string;
  specialties: AssetType[];
  cities: string[];
  areasText: string;
  isVerified: boolean;
  isActive: boolean;
};
type TechnicianField = 'fullName' | 'phone' | 'specialties' | 'cities' | 'areas';
export type TechnicianValues = Pick<
  AdminTechnician,
  'full_name' | 'phone' | 'specialties' | 'cities' | 'areas' | 'is_verified' | 'is_active'
>;

export function technicianFormFrom(t: AdminTechnician): TechnicianForm {
  return {
    fullName: t.full_name,
    phone: t.phone ?? '',
    specialties: t.specialties,
    cities: t.cities,
    areasText: t.areas.join(', '),
    isVerified: t.is_verified,
    isActive: t.is_active,
  };
}

/** "Karrada, Mansour،  Zayouna" → ['Karrada', 'Mansour', 'Zayouna'] (no blanks or repeats). */
export function splitAreas(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of text.split(/[,،\n]/)) {
    const area = part.trim();
    if (area && !seen.has(area.toLowerCase())) {
      seen.add(area.toLowerCase());
      out.push(area);
    }
  }
  return out;
}

export function checkTechnicianForm(f: TechnicianForm): Checked<TechnicianValues, TechnicianField> {
  const errors: Errors<TechnicianField> = {};
  const phone = f.phone.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).trim();
  const areas = splitAreas(f.areasText);
  if (!textOk(f.fullName, 2, 100)) errors.fullName = 'admin.errors.name';
  if (phone && !/^\+?[0-9 ]{7,20}$/.test(phone)) errors.phone = 'bookings.errors.phone';
  // An active, verified technician must be able to receive jobs.
  if (f.isActive && f.isVerified && f.specialties.length === 0) errors.specialties = 'admin.errors.specialties';
  if (f.isActive && f.isVerified && f.cities.length === 0) errors.cities = 'admin.errors.cities';
  if (areas.length > 30 || areas.some((a) => a.length < 2 || a.length > 60)) errors.areas = 'admin.errors.areas';
  if (Object.keys(errors).length > 0) return { values: null, errors };
  return {
    errors,
    values: {
      full_name: f.fullName.trim(),
      phone: phone || null,
      specialties: f.specialties,
      cities: f.cities,
      areas,
      is_verified: f.isVerified,
      is_active: f.isActive,
    },
  };
}

// ------------------------------------------------------------------------------------------
// Maintenance templates (intervals, costs, texts)
// ------------------------------------------------------------------------------------------
export type TemplateForm = {
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  whyAr: string;
  whyEn: string;
  intervalDaysText: string;
  intervalKmText: string;
  seasonMonth: number | null;
  leadDaysText: string;
  leadKmText: string;
  costMinText: string;
  costMaxText: string;
  isActive: boolean;
};
type TemplateField =
  | 'titleAr'
  | 'titleEn'
  | 'descriptionAr'
  | 'descriptionEn'
  | 'whyAr'
  | 'whyEn'
  | 'intervalDays'
  | 'intervalKm'
  | 'seasonMonth'
  | 'leadDays'
  | 'leadKm'
  | 'costMin'
  | 'costMax';
export type TemplateValues = Pick<
  MaintenanceTemplate,
  | 'title_ar'
  | 'title_en'
  | 'description_ar'
  | 'description_en'
  | 'why_ar'
  | 'why_en'
  | 'interval_days'
  | 'interval_km'
  | 'season_month'
  | 'lead_days'
  | 'lead_km'
  | 'cost_min_iqd'
  | 'cost_max_iqd'
  | 'is_active'
>;

const str = (n: number | null) => (n === null ? '' : String(n));

export function templateFormFrom(t: MaintenanceTemplate): TemplateForm {
  return {
    titleAr: t.title_ar,
    titleEn: t.title_en,
    descriptionAr: t.description_ar,
    descriptionEn: t.description_en,
    whyAr: t.why_ar,
    whyEn: t.why_en,
    intervalDaysText: str(t.interval_days),
    intervalKmText: str(t.interval_km),
    seasonMonth: t.season_month,
    leadDaysText: String(t.lead_days),
    leadKmText: String(t.lead_km),
    costMinText: String(t.cost_min_iqd),
    costMaxText: String(t.cost_max_iqd),
    isActive: t.is_active,
  };
}

/**
 * The trigger decides which interval fields exist (same rule as the database):
 * time → days; mileage → km (+ optional days); season → month.
 */
export function checkTemplateForm(f: TemplateForm, trigger: TaskTrigger): Checked<TemplateValues, TemplateField> {
  const errors: Errors<TemplateField> = {};
  const days = parseAmount(f.intervalDaysText);
  const km = parseAmount(f.intervalKmText);
  const leadDays = parseAmount(f.leadDaysText);
  const leadKm = parseAmount(f.leadKmText);
  const costMin = parseAmount(f.costMinText);
  const costMax = parseAmount(f.costMaxText);

  if (!textOk(f.titleAr, 2, 100)) errors.titleAr = 'admin.errors.title';
  if (!textOk(f.titleEn, 2, 100)) errors.titleEn = 'admin.errors.title';
  if (!textOk(f.descriptionAr, 5, 600)) errors.descriptionAr = 'admin.errors.description';
  if (!textOk(f.descriptionEn, 5, 600)) errors.descriptionEn = 'admin.errors.description';
  if (!textOk(f.whyAr, 5, 600)) errors.whyAr = 'admin.errors.description';
  if (!textOk(f.whyEn, 5, 600)) errors.whyEn = 'admin.errors.description';

  if (trigger === 'time' && (days === null || days < 1 || days > 3650)) errors.intervalDays = 'admin.errors.intervalDays';
  if (trigger === 'mileage') {
    if (km === null || km < 100 || km > 200_000) errors.intervalKm = 'admin.errors.intervalKm';
    if (f.intervalDaysText.trim() && (days === null || days < 1 || days > 3650)) {
      errors.intervalDays = 'admin.errors.intervalDays';
    }
  }
  if (trigger === 'season' && (f.seasonMonth === null || f.seasonMonth < 1 || f.seasonMonth > 12)) {
    errors.seasonMonth = 'admin.errors.seasonMonth';
  }
  if (leadDays === null || leadDays > 90) errors.leadDays = 'admin.errors.leadDays';
  if (trigger === 'mileage' && (leadKm === null || leadKm > 5000)) errors.leadKm = 'admin.errors.leadKm';
  if (costMin === null || costMin > 100_000_000) errors.costMin = 'admin.errors.cost';
  if (costMax === null || costMax > 100_000_000) errors.costMax = 'admin.errors.cost';
  else if (costMin !== null && costMax < costMin) errors.costMax = 'admin.errors.costRange';

  if (Object.keys(errors).length > 0) return { values: null, errors };
  return {
    errors,
    values: {
      title_ar: f.titleAr.trim(),
      title_en: f.titleEn.trim(),
      description_ar: f.descriptionAr.trim(),
      description_en: f.descriptionEn.trim(),
      why_ar: f.whyAr.trim(),
      why_en: f.whyEn.trim(),
      interval_days: trigger === 'season' ? null : trigger === 'time' ? days : f.intervalDaysText.trim() ? days : null,
      interval_km: trigger === 'mileage' ? km : null,
      season_month: trigger === 'season' ? f.seasonMonth : null,
      lead_days: leadDays!,
      lead_km: trigger === 'mileage' ? leadKm! : Math.min(leadKm ?? 500, 5000),
      cost_min_iqd: costMin!,
      cost_max_iqd: costMax!,
      is_active: f.isActive,
    },
  };
}

/** A short reason is required when an admin cancels or reassigns. */
export function checkReason(text: string): string | null {
  const reason = text.trim();
  return reason.length >= 3 && reason.length <= 300 ? null : 'admin.errors.reason';
}
