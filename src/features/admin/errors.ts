import type { TFunction } from 'i18next';

import { bookingErrorKey } from '@/features/bookings/rules';
import { friendlyError } from '@/lib/errors';

/** Database error codes from the admin functions → translation keys. */
const KEYS: Record<string, string> = {
  USER_NOT_FOUND: 'admin.errors.userNotFound',
  IS_ADMIN: 'admin.errors.isAdmin',
  TECHNICIAN_NOT_FOUND: 'admin.errors.technicianNotFound',
  INVALID_CITY: 'admin.errors.cities',
  INVALID_PHONE: 'bookings.errors.phone',
  INVALID_NAME: 'admin.errors.name',
  TOO_MANY_AREAS: 'admin.errors.areas',
  NOT_ALLOWED: 'admin.errors.notAllowed',
};

export function adminErrorMessage(error: unknown, t: TFunction): string {
  const err = error as { message?: string; code?: string } | null;
  const message = err?.message ?? '';
  const code = Object.keys(KEYS).find((c) => message.includes(c));
  if (code) return t(KEYS[code]);
  if (err?.code === '23505') return t('admin.errors.codeTaken'); // unique service code
  if (err?.code === '23514') return t('admin.errors.invalidValues'); // a database check failed
  const bookingKey = bookingErrorKey(error);
  return bookingKey ? t(bookingKey) : friendlyError(error, t);
}
