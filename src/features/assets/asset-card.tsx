import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import type { StatusCounts } from '@/features/maintenance/task-view';
import { useLanguage } from '@/providers/language-provider';
import { radius, shadow, spacing, useTheme } from '@/theme';

import { ASSET_ICON, assetSubtitle } from './display';
import type { Asset } from './types';

/** An asset in the Assets tab, with how many of its tasks are overdue / due soon / upcoming. */
export function AssetCard({ asset, counts }: { asset: Asset; counts: StatusCounts }) {
  const { t } = useTranslation();
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const allGood = counts.overdue === 0 && counts.due_soon === 0;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/asset/[id]', params: { id: asset.id } })}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.surface },
        shadow(colors),
        pressed && styles.pressed,
      ]}>
      <View style={styles.top}>
        <View style={[styles.icon, { backgroundColor: colors.primary }]}>
          <Ionicons name={ASSET_ICON[asset.type]} size={26} color={colors.onPrimary} />
        </View>
        <View style={styles.text}>
          <AppText variant="heading" numberOfLines={1}>
            {asset.name}
          </AppText>
          <AppText variant="caption" color="textMuted" numberOfLines={1}>
            {assetSubtitle(asset, t, language)}
          </AppText>
        </View>
        <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={colors.textMuted} />
      </View>
      <View style={styles.badges}>
        {counts.overdue > 0 ? (
          <Badge tone="secondary" label={t('assets.counts.overdue', { n: counts.overdue })} />
        ) : null}
        {counts.due_soon > 0 ? (
          <Badge tone="primary" label={t('assets.counts.dueSoon', { n: counts.due_soon })} />
        ) : null}
        <Badge tone="neutral" label={t('assets.counts.upcoming', { n: counts.upcoming })} />
        {allGood ? <Badge tone="success" label={t('assets.counts.allGood')} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: spacing.xxs },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
