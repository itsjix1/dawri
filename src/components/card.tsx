import { StyleSheet, View, type ViewProps } from 'react-native';

import { radius, shadow, spacing, useTheme } from '@/theme';

export type CardProps = ViewProps & {
  /**
   * default   = soft indigo card
   * highlight = sand card for the most important thing on screen.
   *             Text inside must use color="onPrimary".
   */
  variant?: 'default' | 'highlight';
};

export function Card({ variant = 'default', style, ...rest }: CardProps) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: variant === 'highlight' ? colors.primary : colors.surface },
        shadow(colors),
        style,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
});
