import { StyleSheet, View } from 'react-native';

import { radius, spacing, useTheme } from '@/theme';

import { AppText } from './app-text';

type Props = {
  label: string;
  /** coral (default) for badges and alerts, sand for highlights */
  tone?: 'secondary' | 'primary';
};

/** A small coloured pill with a short label. */
export function Badge({ label, tone = 'secondary' }: Props) {
  const { colors } = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: colors[tone] }]}>
      <AppText variant="caption" color={tone === 'primary' ? 'onPrimary' : 'onSecondary'} style={styles.text}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  text: { fontWeight: '700' },
});
