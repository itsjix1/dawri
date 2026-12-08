import { StyleSheet, View } from 'react-native';

import { radius, spacing, useTheme, type ThemeColors } from '@/theme';

import { AppText } from './app-text';

/**
 * secondary = coral (badges, alerts) · primary = sand (highlights)
 * neutral = quiet grey pill · success = quiet pill with green text
 */
export type BadgeTone = 'secondary' | 'primary' | 'neutral' | 'success';

const TONES: Record<BadgeTone, { bg: keyof ThemeColors; fg: keyof ThemeColors }> = {
  secondary: { bg: 'secondary', fg: 'onSecondary' },
  primary: { bg: 'primary', fg: 'onPrimary' },
  neutral: { bg: 'surfaceMuted', fg: 'text' },
  success: { bg: 'surfaceMuted', fg: 'success' },
};

type Props = {
  label: string;
  tone?: BadgeTone;
};

/** A small coloured pill with a short label. */
export function Badge({ label, tone = 'secondary' }: Props) {
  const { colors } = useTheme();
  const { bg, fg } = TONES[tone];
  return (
    <View style={[styles.badge, { backgroundColor: colors[bg] }]}>
      <AppText variant="caption" color={fg} style={styles.text}>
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
