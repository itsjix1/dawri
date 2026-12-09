import type { TFunction } from 'i18next';

import { adminErrorMessage } from '@/features/admin/errors';

/** Database error codes from the application functions → translation keys. */
const KEYS: Record<string, string> = {
  ACCOUNT_REQUIRED: 'bookings.errors.accountRequired',
  ALREADY_TECHNICIAN: 'apply.errors.alreadyTechnician',
  APPLICATION_PENDING: 'apply.errors.pending',
  APPLICATION_REVIEWED: 'apply.errors.reviewed',
  APPLICATION_NOT_FOUND: 'apply.errors.notFound',
  INVALID_SPECIALTIES: 'admin.errors.specialties',
  INVALID_EXPERIENCE: 'apply.errors.years',
};

export function applicationErrorMessage(error: unknown, t: TFunction): string {
  const message = (error as { message?: string } | null)?.message ?? '';
  const code = Object.keys(KEYS).find((c) => message.includes(c));
  return code ? t(KEYS[code]) : adminErrorMessage(error, t);
}
