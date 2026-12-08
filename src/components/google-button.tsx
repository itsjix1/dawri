import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, type PressableProps } from 'react-native';

import { radius, spacing, useTheme } from '@/theme';

import { AppText } from './app-text';

/**
 * Google's own button colours (Google Identity branding guidelines). They are
 * deliberately NOT our theme colours: Google requires these exact values.
 *   Dark:  fill #131314, 1px stroke #8E918F, text #E3E3E3
 *   Light: fill #FFFFFF, 1px stroke #747775, text #1F1F1F
 */
const GOOGLE = {
  dark: { fill: '#131314', stroke: '#8E918F', text: '#E3E3E3' },
  light: { fill: '#FFFFFF', stroke: '#747775', text: '#1F1F1F' },
} as const;

// The official multi-colour "G", cropped unchanged from Google's sign-in asset bundle.
const G_LOGO = {
  dark: require('@/assets/images/google-g-dark.png'),
  light: require('@/assets/images/google-g-light.png'),
};

type Props = Omit<PressableProps, 'children'> & { loading?: boolean };

/** "Continue with Google": follows Google's branding rules, translated AR/EN. */
export function GoogleButton({ loading, disabled, style, ...rest }: Props) {
  const { t } = useTranslation();
  const { dark } = useTheme();
  const g = dark ? GOOGLE.dark : GOOGLE.light;
  const label = t('auth.continueWithGoogle');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      disabled={disabled || loading}
      style={(state) => [
        styles.base,
        { backgroundColor: g.fill, borderColor: g.stroke },
        (state.pressed || disabled) && styles.dim,
        typeof style === 'function' ? style(state) : style,
      ]}
      {...rest}>
      {loading ? (
        <ActivityIndicator color={g.text} />
      ) : (
        <>
          <Image source={dark ? G_LOGO.dark : G_LOGO.light} style={styles.logo} accessible={false} />
          {/* The style colour overrides AppText's theme colour: Google's text colour must win. */}
          <AppText style={[styles.label, { color: g.text }]} numberOfLines={1}>
            {label}
          </AppText>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Google's Android spacing scaled to our 56px button: 12 before the logo, 10 after it,
  // 12 after the text. The pill shape is one of Google's approved shapes.
  base: {
    minHeight: 56,
    borderWidth: 1,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingStart: spacing.md,
    paddingEnd: spacing.md,
    gap: spacing.md,
  },
  dim: { opacity: 0.85 },
  logo: { width: 24, height: 24 },
  label: { fontSize: 16, lineHeight: 22, fontWeight: '500' },
});
