import type { TFunction } from 'i18next';

import type { Language } from '@/i18n';
import { formatNumber } from '@/lib/format';
import type { MaintenanceTemplate } from '@/features/maintenance/types';

/** "Every 180 days", "Every 5,000 km or 180 days", "Before June". */
export function templateRuleText(tpl: MaintenanceTemplate, t: TFunction, language: Language): string {
  const n = (v: number) => formatNumber(v, language);
  if (tpl.trigger === 'season' && tpl.season_month) {
    return t('admin.templates.rule.season', { month: t(`admin.months.${tpl.season_month}`) });
  }
  if (tpl.trigger === 'mileage' && tpl.interval_km) {
    return tpl.interval_days
      ? t('admin.templates.rule.kmOrDays', { km: n(tpl.interval_km), days: n(tpl.interval_days) })
      : t('admin.templates.rule.km', { km: n(tpl.interval_km) });
  }
  return t('admin.templates.rule.days', { days: n(tpl.interval_days ?? 0) });
}
