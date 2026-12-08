import type { BadgeTone } from '@/components/badge';
import type { Language } from '@/i18n';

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
