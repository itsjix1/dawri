/**
 * Dawri palette: the single source of truth for colours.
 * Screens never use hex values directly. They read from `useTheme().colors`.
 *
 * Deep indigo background, soft indigo cards, warm sand as the main accent,
 * soft coral as the secondary accent. Dark is the default look.
 *
 * Contrast (WCAG): every text/background pair below is at least 4.5:1.
 *   text on background 12:1 · textMuted on surface 5.4:1 · onPrimary on primary 8:1
 *   onSecondary on secondary 6.8:1 · accentText on surface 5.7:1 (dark) / 5.4:1 (light)
 */
export const palette = {
  indigo900: '#312C51', // background (dark), text on sand/coral
  indigo700: '#48426D', // cards / surfaces (dark)
  indigo600: '#5A5482',
  indigo800: '#3C3760',
  sand: '#F0C38E', // primary accent
  coral: '#F1AA9B', // secondary accent
  offWhite: '#F7F4FB',
  lavender100: '#ECE8F4',
  lavender50: '#F6F3FA',
};

export const darkColors = {
  background: palette.indigo900,
  surface: palette.indigo700,
  /** Inputs, segmented-control tracks: a step between background and surface. */
  surfaceMuted: palette.indigo800,
  border: palette.indigo600,
  text: palette.offWhite,
  textMuted: '#C9C3E0',

  /** Warm sand: main buttons, highlighted cards, active tab. */
  primary: palette.sand,
  /** Text/icons placed ON a sand background. */
  onPrimary: palette.indigo900,
  /** Soft coral: badges, secondary actions, alerts. */
  secondary: palette.coral,
  onSecondary: palette.indigo900,
  /** The accent when used as text on a normal background (links, icons). */
  accentText: palette.sand,

  danger: '#FFA8A8',
  success: '#9BE3B8',
  /** Shadow colour for cards and buttons. */
  shadow: '#000000',
};

export type ThemeColors = typeof darkColors;

/** Light variant: same accents, light lavender surfaces, indigo text. */
export const lightColors: ThemeColors = {
  background: palette.lavender50,
  surface: '#FFFFFF',
  surfaceMuted: palette.lavender100,
  border: '#DDD7EA',
  text: palette.indigo900,
  textMuted: '#5E5880',

  primary: palette.sand,
  onPrimary: palette.indigo900,
  secondary: palette.coral,
  onSecondary: palette.indigo900,
  // Sand is too pale to read as text on white, so use a deeper sand-brown.
  accentText: '#8A5A1F',

  danger: '#B3261E',
  success: '#1E7A46',
  shadow: '#312C51',
};
