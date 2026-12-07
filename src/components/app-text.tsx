import { Text, type TextProps } from 'react-native';

import { typography, useTheme, type ThemeColors, type TypographyVariant } from '@/theme';

export type AppTextProps = TextProps & {
  variant?: TypographyVariant;
  color?: keyof ThemeColors;
};

/**
 * The only Text component screens should use.
 * Alignment: we deliberately do NOT set `textAlign`. React Native aligns text to the
 * "start" of the current layout direction, so it sits on the right in Arabic and on
 * the left in English automatically. Use `textAlign: 'center'` when you need centering.
 */
export function AppText({ variant = 'body', color = 'text', style, ...rest }: AppTextProps) {
  const { colors } = useTheme();
  return <Text style={[typography[variant], { color: colors[color] }, style]} {...rest} />;
}
