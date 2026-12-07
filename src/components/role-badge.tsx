import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { UserRole } from '@/features/profile/types';
import { radius, spacing, useTheme } from '@/theme';

import { AppText } from './app-text';

export function RoleBadge({ role }: { role: UserRole }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: colors.primarySoft }]}>
      <AppText variant="caption" color="primary" style={styles.text}>
        {t(`roles.${role}`)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  text: { fontWeight: '700' },
});
