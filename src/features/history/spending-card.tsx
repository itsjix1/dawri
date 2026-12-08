import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Card } from '@/components/card';
import { parts, todayISO } from '@/features/maintenance/dates';
import { formatNumber } from '@/lib/format';
import { useLanguage } from '@/providers/language-provider';
import { radius, spacing, useTheme } from '@/theme';

import { formatIQD } from './display';
import { barHeights, type SpendingSummary } from './spending';

const CHART_HEIGHT = 72;

/** This year, last year, and a small bar per month (January first; flips in Arabic). */
export function SpendingCard({ summary }: { summary: SpendingSummary }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { colors } = useTheme();
  const heights = barHeights(summary.months);
  const currentMonth = parts(todayISO()).month - 1;

  return (
    <Card>
      <AppText variant="label" color="textMuted">
        {t('history.spending.title')}
      </AppText>
      <View style={styles.totals}>
        <View style={styles.total}>
          <AppText variant="title" color="accentText">
            {formatIQD(summary.thisYear, t, language)}
          </AppText>
          <AppText variant="caption" color="textMuted">
            {t('history.spending.thisYear')}
          </AppText>
        </View>
        <View style={styles.total}>
          <AppText variant="heading">{formatIQD(summary.lastYear, t, language)}</AppText>
          <AppText variant="caption" color="textMuted">
            {t('history.spending.lastYear')}
          </AppText>
        </View>
      </View>

      <View
        style={styles.chart}
        accessible
        accessibilityLabel={t('history.spending.chartLabel', {
          months: summary.months
            .map((m, i) => (m > 0 ? `${formatNumber(i + 1, language)}: ${formatIQD(m, t, language)}` : null))
            .filter(Boolean)
            .join(', ') || t('history.spending.none'),
        })}>
        {heights.map((h, i) => (
          <View key={i} style={styles.column}>
            <View style={[styles.track, { backgroundColor: colors.surfaceMuted }]}>
              <View
                style={[
                  styles.bar,
                  {
                    height: h > 0 ? Math.max(4, h * CHART_HEIGHT) : 0,
                    backgroundColor: i === currentMonth ? colors.primary : colors.secondary,
                  },
                ]}
              />
            </View>
            <AppText variant="caption" color={i === currentMonth ? 'accentText' : 'textMuted'}>
              {formatNumber(i + 1, language)}
            </AppText>
          </View>
        ))}
      </View>
      {summary.costedCount === 0 ? (
        <AppText variant="caption" color="textMuted">
          {t('history.spending.hint')}
        </AppText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  totals: { flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' },
  total: { flex: 1, minWidth: 120, gap: spacing.xxs },
  chart: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.sm },
  column: { flex: 1, alignItems: 'center', gap: spacing.xs },
  track: {
    width: '100%',
    height: CHART_HEIGHT,
    borderRadius: radius.sm,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  bar: { width: '100%', borderRadius: radius.sm },
});
