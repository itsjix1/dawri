/**
 * Booking rules used by the screens, as pure functions. The database enforces the
 * same rules (create_booking, set_booking_status); these keep the UI in step.
 * Unit tests: ./__tests__/rules-test.ts
 */
import { addDays, type ISODate } from '@/features/maintenance/dates';

import type { BookingStatus, Service } from './types';

/** Bookable from tomorrow, for this many days (the database allows up to 30). */
export const BOOKING_DAYS_AHEAD = 14;

export function bookableDates(today: ISODate, count = BOOKING_DAYS_AHEAD): ISODate[] {
  return Array.from({ length: count }, (_, i) => addDays(today, i + 1));
}

/** The fixed price for this asset: per AC unit for per-unit services. */
export function servicePrice(service: Pick<Service, 'price_iqd' | 'per_unit'>, acUnits: number | null): number {
  return service.per_unit ? service.price_iqd * Math.max(1, acUnits ?? 1) : service.price_iqd;
}

/** Services that cover this task first (recommended), then the others, by sort order. */
export function sortServicesForTask<T extends Pick<Service, 'template_ids' | 'sort_order'>>(
  services: T[],
  templateId: string | null,
): T[] {
  const covers = (s: T) => (templateId && s.template_ids.includes(templateId) ? 0 : 1);
  return [...services].sort((a, b) => covers(a) - covers(b) || a.sort_order - b.sort_order);
}

/** Arabic/Persian digits → 0-9. */
export function toAsciiDigits(text: string): string {
  return text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export type DetailsForm = { area: string; address: string; phone: string; notes: string };
export type DetailsErrors = Partial<Record<keyof DetailsForm, string>>;

/** Same limits as the database (bookings table checks). Returns translation keys. */
export function validateDetails(form: DetailsForm): DetailsErrors {
  const errors: DetailsErrors = {};
  const area = form.area.trim();
  const address = form.address.trim();
  const phone = toAsciiDigits(form.phone.trim());
  if (area.length < 2 || area.length > 60) errors.area = 'bookings.errors.area';
  if (address.length < 5 || address.length > 300) errors.address = 'bookings.errors.address';
  if (!/^\+?[0-9 ]{7,20}$/.test(phone)) errors.phone = 'bookings.errors.phone';
  if (form.notes.trim().length > 500) errors.notes = 'bookings.errors.notes';
  return errors;
}

export const OPEN_STATUSES: BookingStatus[] = ['pending', 'assigned', 'accepted', 'on_the_way'];

export function isOpen(status: BookingStatus): boolean {
  return OPEN_STATUSES.includes(status);
}

/** The customer may cancel until a technician accepts. */
export function canCustomerCancel(status: BookingStatus): boolean {
  return status === 'pending' || status === 'assigned';
}

/** The technician's next step from a status (null = nothing to do). */
export function technicianNextStatus(status: BookingStatus): BookingStatus | null {
  switch (status) {
    case 'assigned':
      return 'accepted';
    case 'accepted':
      return 'on_the_way';
    case 'on_the_way':
      return 'done';
    default:
      return null;
  }
}

/** The database's short error codes → translation keys. */
const ERROR_KEYS: Record<string, string> = {
  ACCOUNT_REQUIRED: 'bookings.errors.accountRequired',
  ASSET_NOT_FOUND: 'bookings.errors.assetNotFound',
  TASK_NOT_FOUND: 'bookings.errors.taskNotFound',
  ALREADY_BOOKED: 'bookings.errors.alreadyBooked',
  INVALID_DATE: 'bookings.errors.invalidDate',
  SERVICE_UNAVAILABLE: 'bookings.errors.serviceUnavailable',
  INVALID_STATUS_CHANGE: 'bookings.errors.statusChanged',
  BOOKING_NOT_FOUND: 'bookings.errors.notFound',
  ALREADY_RATED: 'ratings.errors.alreadyRated',
  NOT_RATEABLE: 'ratings.errors.notRateable',
  INVALID_RATING: 'ratings.errors.pickStars',
};

export function bookingErrorKey(error: unknown): string | null {
  const message = (error as { message?: string } | null)?.message ?? '';
  const code = Object.keys(ERROR_KEYS).find((c) => message.includes(c));
  return code ? ERROR_KEYS[code] : null;
}
