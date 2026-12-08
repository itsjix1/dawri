import { useThemeMode } from '@/providers/theme-provider';

import { darkColors, lightColors, type ThemeColors } from './colors';

export { type ThemeColors } from './colors';

/** 4-point spacing scale: spacing.md = 16 */
export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

/** Soft, rounded look: cards use `lg`/`xl`, buttons and chips use `pill`. */
export const radius = {
  sm: 12,
  md: 20,
  lg: 24,
  xl: 28,
  pill: 999,
} as const;

export const typography = {
  display: { fontSize: 34, lineHeight: 42, fontWeight: '800' },
  title: { fontSize: 28, lineHeight: 36, fontWeight: '800' },
  heading: { fontSize: 20, lineHeight: 28, fontWeight: '700' },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
  label: { fontSize: 15, lineHeight: 20, fontWeight: '700' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
} as const;

export type TypographyVariant = keyof typeof typography;

/** Soft drop shadow. Spread it into a style: `[styles.card, shadow(colors)]`. */
export function shadow(colors: ThemeColors, level: 'sm' | 'md' = 'md') {
  return level === 'md'
    ? { shadowColor: colors.shadow, shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 6 }
    : { shadowColor: colors.shadow, shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3 };
}

export type Theme = {
  dark: boolean;
  colors: ThemeColors;
};

/** Returns the colours for the theme the user picked (dark by default). */
export function useTheme(): Theme {
  const { mode } = useThemeMode();
  const dark = mode === 'dark';
  return { dark, colors: dark ? darkColors : lightColors };
}
