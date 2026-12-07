import { ActivityIndicator, Pressable, StyleSheet, type PressableProps } from 'react-native';

import { radius, spacing, useTheme } from '@/theme';

import { AppText } from './app-text';

type Variant = 'primary' | 'secondary' | 'danger';

export type ButtonProps = Omit<PressableProps, 'children'> & {
  title: string;
  variant?: Variant;
  loading?: boolean;
};

export function Button({ title, variant = 'primary', loading, disabled, style, ...rest }: ButtonProps) {
  const { colors } = useTheme();
  const isDisabled = disabled || loading;

  const background = {
    primary: colors.primary,
    secondary: colors.surfaceMuted,
    danger: 'transparent',
  }[variant];
  const textColor = ({ primary: 'primaryText', secondary: 'text', danger: 'danger' } as const)[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      style={(state) => [
        styles.base,
        { backgroundColor: background },
        variant === 'danger' && { borderWidth: 1, borderColor: colors.danger },
        (state.pressed || isDisabled) && { opacity: 0.7 },
        typeof style === 'function' ? style(state) : style,
      ]}
      {...rest}>
      {loading ? (
        <ActivityIndicator color={colors[textColor]} />
      ) : (
        <AppText variant="label" color={textColor} style={styles.label}>
          {title}
        </AppText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 50,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 16, textAlign: 'center' },
});
