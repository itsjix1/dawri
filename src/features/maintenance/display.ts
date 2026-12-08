import type { TFunction } from 'i18next';

import type { BadgeTone } from '@/components/badge';
import type { Language } from '@/i18n';
import { formatDate, formatNumber } from '@/lib/format';

import type { WithStatus } from './task-view';
import type { MaintenanceTask, MaintenanceTemplate, TaskStatus } from './types';

type LocalizedField = 'title' | 'description' | 'why';

/** A template's text in the current language. */
export function localized(template: MaintenanceTemplate, field: LocalizedField, lang: Language): string {
  return template[`${field}_${lang}`];
}

export const STATUS_TONE: Record<TaskStatus, BadgeTone> = {
  overdue: 'secondary', // coral = alert
  due_soon: 'primary', // sand = needs attention soon
  upcoming: 'neutral',
  done: 'success',
};

/**
 * "Due 31 Mar 2027 · or at 85,000 km (4,000 km left)". Covers date-only,
 * km-only and "whichever comes first" tasks.
 */
export function dueText(
  task: WithStatus<Pick<MaintenanceTask, 'next_due_date' | 'next_due_km'>>,
  t: TFunction,
  lang: Language,
): string {
  const parts: string[] = [];
  if (task.next_due_date && task.daysLeft !== null) {
    const date = formatDate(task.next_due_date, lang);
    if (task.daysLeft === 0) parts.push(t('tasks.due.today'));
    else if (task.daysLeft < 0) parts.push(t('tasks.due.dateOverdue', { date }));
    else parts.push(t('tasks.due.date', { date }));
  }
  if (task.next_due_km !== null) {
    const km = formatNumber(task.next_due_km, lang);
    let text: string;
    if (task.kmLeft === null) text = t('tasks.due.kmAt', { km });
    else if (task.kmLeft <= 0) text = t('tasks.due.kmPassed', { km });
    else text = t('tasks.due.kmLeft', { km, left: formatNumber(task.kmLeft, lang) });
    parts.push(parts.length > 0 ? `${t('tasks.due.or')} ${text}` : text);
  }
  return parts.join(' · ');
}
