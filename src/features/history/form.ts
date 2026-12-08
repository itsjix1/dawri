import { MAX_ODOMETER_KM, parseWholeNumber } from '@/features/assets/form';
import type { ISODate } from '@/features/maintenance/dates';

import type { LogInput, LogWithContext, PerformedBy } from './types';

/** Highest cost we accept for one record (1 billion IQD), same as the database. */
export const MAX_COST_IQD = 1_000_000_000;
export const MAX_NOTES = 1000;
export const MAX_TITLE = 120;

/** What the user typed (text fields stay text until saved). */
export type LogFormState = {
  title: string;
  date: ISODate;
  kmText: string;
  costText: string;
  performedBy: PerformedBy;
  notes: string;
};

export type LogFormErrors = Partial<Record<'title' | 'date' | 'km' | 'cost' | 'notes', string>>;

export type LogFormRules = {
  /** Unplanned repair: needs a title. */
  needsTitle: boolean;
  /** Show and check the km field (cars). */
  isCar: boolean;
  /** Mileage tasks need the km to calculate the next due km. */
  kmRequired: boolean;
  today: ISODate;
};

export function emptyLogForm(today: ISODate, odometerKm: number | null): LogFormState {
  return {
    title: '',
    date: today,
    kmText: odometerKm !== null ? String(odometerKm) : '',
    costText: '',
    performedBy: 'self',
    notes: '',
  };
}

export function logFormFrom(log: LogWithContext): LogFormState {
  return {
    title: log.title ?? '',
    date: log.performed_at,
    kmText: log.odometer_km !== null ? String(log.odometer_km) : '',
    costText: log.cost_iqd !== null ? String(log.cost_iqd) : '',
    performedBy: log.performed_by,
    notes: log.notes ?? '',
  };
}

/**
 * Checks the form. Returns translation keys for errors, or the cleaned input.
 * Cost and km accept Arabic digits and thousands separators ("35,000", "٣٥٬٠٠٠").
 */
export function validateLogForm(
  form: LogFormState,
  rules: LogFormRules,
): { errors: LogFormErrors; input: LogInput | null } {
  const errors: LogFormErrors = {};

  const title = form.title.trim();
  if (rules.needsTitle && !title) errors.title = 'history.errors.titleRequired';
  if (title.length > MAX_TITLE) errors.title = 'history.errors.titleTooLong';

  if (form.date > rules.today) errors.date = 'history.errors.dateFuture';

  let km: number | null = null;
  if (rules.isCar) {
    const text = form.kmText.trim();
    km = text ? parseWholeNumber(text) : null;
    if ((text && km === null) || (km !== null && km > MAX_ODOMETER_KM) || (rules.kmRequired && km === null)) {
      errors.km = 'history.errors.kmInvalid';
    }
  }

  const costText = form.costText.trim();
  const cost = costText ? parseWholeNumber(costText) : null;
  if ((costText && cost === null) || (cost !== null && cost > MAX_COST_IQD)) {
    errors.cost = 'history.errors.costInvalid';
  }

  const notes = form.notes.trim();
  if (notes.length > MAX_NOTES) errors.notes = 'history.errors.notesTooLong';

  if (Object.keys(errors).length > 0) return { errors, input: null };
  return {
    errors,
    input: {
      title: title || null,
      performedAt: form.date,
      km: rules.isCar ? km : null,
      costIqd: cost,
      performedBy: form.performedBy,
      notes: notes || null,
    },
  };
}
