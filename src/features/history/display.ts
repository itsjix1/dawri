import type { TFunction } from 'i18next';

import type { Language } from '@/i18n';
import { formatNumber } from '@/lib/format';

import type { LogWithContext } from './types';

/** Planned jobs show the task's name; unplanned repairs show what the user typed. */
export function logTitle(log: LogWithContext, language: Language): string {
  if (log.template) return language === 'ar' ? log.template.title_ar : log.template.title_en;
  return log.title ?? '';
}

/** "35,000 IQD" / "٣٥٬٠٠٠ د.ع" */
export function formatIQD(amount: number, t: TFunction, language: Language): string {
  return t('money.iqd', { amount: formatNumber(amount, language) });
}
