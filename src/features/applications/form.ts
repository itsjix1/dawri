/**
 * The "Join as a technician" form as a pure function: what the user typed → checked
 * values to send. Same limits as apply_as_technician() in the database.
 * Unit tests: ./__tests__/form-test.ts
 */
import { parseAmount, splitAreas } from '@/features/admin/forms';
import { toAsciiDigits } from '@/features/bookings/rules';
import type { AssetType } from '@/features/maintenance/types';

export type ApplicationForm = {
  fullName: string;
  phone: string;
  specialties: AssetType[];
  city: string | null;
  areasText: string;
  yearsText: string;
  experience: string;
};

export type ApplicationValues = {
  fullName: string;
  phone: string;
  specialties: AssetType[];
  city: string;
  areas: string[];
  experienceYears: number;
  experience: string | null;
};

type Field = 'fullName' | 'phone' | 'specialties' | 'city' | 'areas' | 'years' | 'experience';
export type ApplicationErrors = Partial<Record<Field, string>>;

export function emptyApplicationForm(prefill: { fullName?: string; phone?: string | null; city?: string | null }): ApplicationForm {
  return {
    fullName: prefill.fullName ?? '',
    phone: prefill.phone ?? '',
    specialties: [],
    city: prefill.city ?? null,
    areasText: '',
    yearsText: '',
    experience: '',
  };
}

/** Returns translation keys for the fields that are wrong, or the values to send. */
export function checkApplicationForm(f: ApplicationForm): { values: ApplicationValues | null; errors: ApplicationErrors } {
  const errors: ApplicationErrors = {};
  const fullName = f.fullName.trim();
  const phone = toAsciiDigits(f.phone).trim();
  const areas = splitAreas(f.areasText);
  const years = parseAmount(toAsciiDigits(f.yearsText));
  const experience = f.experience.trim();

  if (fullName.length < 2 || fullName.length > 100) errors.fullName = 'admin.errors.name';
  if (!/^\+?[0-9 ]{7,20}$/.test(phone)) errors.phone = 'bookings.errors.phone';
  if (f.specialties.length === 0) errors.specialties = 'admin.errors.specialties';
  if (!f.city) errors.city = 'apply.errors.city';
  if (areas.length > 30 || areas.some((a) => a.length < 2 || a.length > 60)) errors.areas = 'admin.errors.areas';
  if (years === null || years > 60) errors.years = 'apply.errors.years';
  if (experience.length > 1000) errors.experience = 'apply.errors.experience';

  if (Object.keys(errors).length > 0) return { values: null, errors };
  return {
    errors,
    values: {
      fullName,
      phone,
      specialties: f.specialties,
      city: f.city!,
      areas,
      experienceYears: years!,
      experience: experience || null,
    },
  };
}
