import type { TFunction } from 'i18next';

import type { BadgeTone } from '@/components/badge';
import { formatIQD } from '@/features/history/display';
import { formatNumber } from '@/lib/format';
import type { Language } from '@/i18n';

import type { PriceView } from './rules';
import type { BookingStatus } from './types';

export const BOOKING_TONE: Record<BookingStatus, BadgeTone> = {
  pending: 'neutral',
  assigned: 'primary',
  accepted: 'primary',
  on_the_way: 'secondary',
  done: 'success',
  cancelled: 'neutral',
};

export function serviceTitle(service: { title_ar: string; title_en: string }, language: Language): string {
  return language === 'ar' ? service.title_ar : service.title_en;
}

export function serviceDescription(
  service: { description_ar: string; description_en: string },
  language: Language,
): string {
  return language === 'ar' ? service.description_ar : service.description_en;
}

/** "35,000 IQD", or "20,000 – 150,000 IQD" for an estimate. */
export function formatPrice(price: PriceView, t: TFunction, language: Language): string {
  if (price.max === null || price.max === price.min) return formatIQD(price.min, t, language);
  return t('quotes.range', { min: formatNumber(price.min, language), max: formatIQD(price.max, t, language) });
}
