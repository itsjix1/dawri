import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, type PressableProps } from 'react-native';

import { radius, useTheme, type ThemeColors } from '@/theme';

type Variant = 'primary' | 'secondary' | 'surface';

export type IconButtonProps = Omit<PressableProps, 'children'> & {
  icon: keyof typeof Ionicons.glyphMap;
  /** Read aloud by screen readers, since there is no visible text. */
  accessibilityLabel: string;
  variant?: Variant;
  size?: number;
};

const VARIANTS: Record<Variant, { bg: keyof ThemeColors; fg: keyof ThemeColors }> = {
  primary: { bg: 'primary', fg: 'onPrimary' },
  secondary: { bg: 'secondary', fg: 'onSecondary' },
  surface: { bg: 'surfaceMuted', fg: 'text' },
};

/** A round button that shows only an icon. */
export function IconButton({ icon, variant = 'surface', size = 44, style, ...rest }: IconButtonProps) {
  const { colors } = useTheme();
  const v = VARIANTS[variant];
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={8}
      style={(state) => [
        styles.base,
        { width: size, height: size, backgroundColor: colors[v.bg] },
        state.pressed && styles.pressed,
        typeof style === 'function' ? style(state) : style,
      ]}
      {...rest}>
      <Ionicons name={icon} size={Math.round(size * 0.45)} color={colors[v.fg]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8, transform: [{ scale: 0.95 }] },
});
