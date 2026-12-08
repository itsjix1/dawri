import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { formatDate, formatNumber } from '@/lib/format';
import { useLanguage } from '@/providers/language-provider';
import { radius, spacing, useTheme } from '@/theme';

import { formatIQD, logTitle } from './display';
import type { LogWithContext } from './types';

/** One history record. Tapping opens it for editing. */
export function LogRow({ log, showAsset = false }: { log: LogWithContext; showAsset?: boolean }) {
  const { t } = useTranslation();
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();

  const details = [
    formatDate(log.performed_at, language),
    log.odometer_km !== null ? t('tasks.due.kmAt', { km: formatNumber(log.odometer_km, language) }) : null,
    t(`history.by.${log.performed_by}`),
    showAsset ? log.asset.name : null,
  ].filter(Boolean);

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/history/[id]', params: { id: log.id } })}
      style={({ pressed }) => [styles.row, { backgroundColor: colors.surface }, pressed && styles.pressed]}>
      <View style={[styles.icon, { backgroundColor: colors.surfaceMuted }]}>
        <Ionicons name={log.booking_id ? 'construct' : 'checkmark-done'} size={18} color={colors.accentText} />
      </View>
      <View style={styles.text}>
        <AppText variant="label">{logTitle(log, language)}</AppText>
        <AppText variant="caption" color="textMuted">
          {details.join(' · ')}
        </AppText>
      </View>
      {log.cost_iqd !== null ? (
        <AppText variant="label" color="accentText">
          {formatIQD(log.cost_iqd, t, language)}
        </AppText>
      ) : null}
      <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  pressed: { opacity: 0.8 },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: spacing.xxs },
});
