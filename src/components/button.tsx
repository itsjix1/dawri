import { ActivityIndicator, Pressable, StyleSheet, type PressableProps } from 'react-native';

import { radius, shadow, spacing, useTheme, type ThemeColors } from '@/theme';

import { AppText } from './app-text';

/**
 * primary   = sand pill, the main action on a screen
 * secondary = coral pill, a secondary action
 * ghost     = card-coloured pill, a quiet action
 * danger    = outlined in the danger colour (sign out, delete)
 */
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

export type ButtonProps = Omit<PressableProps, 'children'> & {
  title: string;
  variant?: Variant;
  loading?: boolean;
};

const VARIANTS: Record<Variant, { bg: keyof ThemeColors | null; text: keyof ThemeColors }> = {
  primary: { bg: 'primary', text: 'onPrimary' },
  secondary: { bg: 'secondary', text: 'onSecondary' },
  ghost: { bg: 'surface', text: 'text' },
  danger: { bg: null, text: 'danger' },
};

export function Button({ title, variant = 'primary', loading, disabled, style, ...rest }: ButtonProps) {
  const { colors } = useTheme();
  const isDisabled = disabled || loading;
  const v = VARIANTS[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      style={(state) => [
        styles.base,
        { backgroundColor: v.bg ? colors[v.bg] : 'transparent' },
        variant === 'primary' && shadow(colors, 'sm'),
        variant === 'danger' && { borderWidth: 1.5, borderColor: colors.danger },
        state.pressed && styles.pressed,
        isDisabled && styles.disabled,
        typeof style === 'function' ? style(state) : style,
      ]}
      {...rest}>
      {loading ? (
        <ActivityIndicator color={colors[v.text]} />
      ) : (
        <AppText variant="label" color={v.text} style={styles.label}>
          {title}
        </AppText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 56,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.6 },
  label: { fontSize: 16, textAlign: 'center' },
});
