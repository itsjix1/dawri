import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { ASSET_ICON } from '@/features/assets/display';
import { useLanguage } from '@/providers/language-provider';
import { radius, shadow, spacing, useTheme } from '@/theme';

import type { TaskWithContext } from './api';
import { dueText, localized, STATUS_TONE } from './display';
import type { WithStatus } from './task-view';

type Props = {
  task: WithStatus<TaskWithContext>;
  /** Show which asset it belongs to (on the dashboard, where tasks are mixed). */
  showAsset?: boolean;
};

/** One task in a list: title, when it's due, status. Opens the task detail. */
export function TaskRow({ task, showAsset }: Props) {
  const { t } = useTranslation();
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const title = localized(task.template, 'title', language);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${t(`tasks.status.${task.status}`)}`}
      onPress={() => router.push({ pathname: '/task/[id]', params: { id: task.id } })}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: colors.surface },
        shadow(colors, 'sm'),
        pressed && styles.pressed,
      ]}>
      <View style={[styles.icon, { backgroundColor: colors.surfaceMuted }]}>
        <Ionicons name={ASSET_ICON[task.asset.type]} size={20} color={colors.accentText} />
      </View>
      <View style={styles.text}>
        <AppText variant="label" numberOfLines={2}>
          {title}
        </AppText>
        {showAsset ? (
          <AppText variant="caption" color="textMuted" numberOfLines={1}>
            {task.asset.name}
          </AppText>
        ) : null}
        <AppText variant="caption" color="textMuted">
          {dueText(task, t, language)}
        </AppText>
        <Badge label={t(`tasks.status.${task.status}`)} tone={STATUS_TONE[task.status]} />
      </View>
      {/* Chevron points "forward": right in English, left in Arabic. */}
      <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  pressed: { opacity: 0.85 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: spacing.xs },
});
