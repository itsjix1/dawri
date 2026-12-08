import type { Language } from '@/i18n';

/** Iraqi Arabic uses Arabic-Indic digits (١٢٣); English uses 123. */
function locale(lang: Language): string {
  return lang === 'ar' ? 'ar-IQ' : 'en-GB';
}

/** "31 Mar 2027" / "٣١ آذار ٢٠٢٧" for a "YYYY-MM-DD" date. */
export function formatDate(date: string, lang: Language): string {
  const [y, m, d] = date.split('-').map(Number);
  try {
    // Noon UTC so no time zone can move it to another day.
    return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString(locale(lang), {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    return date;
  }
}

/** 85000 → "85,000" / "٨٥٬٠٠٠" */
export function formatNumber(n: number, lang: Language): string {
  try {
    return n.toLocaleString(locale(lang));
  } catch {
    return String(n);
  }
}
