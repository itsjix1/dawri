/**
 * Brand palette. Teal = protection/prevention, amber = attention (due soon).
 * Screens never use hex values directly — they read from `useTheme().colors`.
 */
export const palette = {
  teal700: '#0F766E',
  teal600: '#0D9488',
  teal100: '#CCFBF1',
  teal900: '#134E4A',
  amber500: '#F59E0B',
  red600: '#DC2626',
  red400: '#F87171',
  green600: '#16A34A',
};

export const lightColors = {
  background: '#F6F8F8',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF2F2',
  border: '#DDE3E3',
  text: '#0B1F1E',
  textMuted: '#5B6B6A',
  primary: palette.teal700,
  primaryText: '#FFFFFF',
  primarySoft: palette.teal100,
  warning: palette.amber500,
  danger: palette.red600,
  success: palette.green600,
};

export type ThemeColors = typeof lightColors;

export const darkColors: ThemeColors = {
  background: '#0B1211',
  surface: '#141D1C',
  surfaceMuted: '#1C2827',
  border: '#2A3837',
  text: '#ECF3F2',
  textMuted: '#9AABA9',
  primary: '#2DD4BF',
  primaryText: '#042F2B',
  primarySoft: palette.teal900,
  warning: palette.amber500,
  danger: palette.red400,
  success: '#4ADE80',
};
