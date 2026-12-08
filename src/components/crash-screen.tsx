import Ionicons from '@expo/vector-icons/Ionicons';
import type { ErrorBoundaryProps } from 'expo-router';
import { router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import i18n, { isRTLLanguage, type Language } from '@/i18n';
import { darkColors } from '@/theme/colors';
import { radius, spacing, typography } from '@/theme';
import { logHandled } from '@/lib/log';

/**
 * Shown instead of a crashed screen (Expo Router's ErrorBoundary). It may render
 * outside our providers, so it uses the i18n instance and the default colors directly,
 * and plain <Text> (AppText needs the language provider).
 */
export function CrashScreen({ error, retry }: ErrorBoundaryProps) {
  const language = (i18n.language === 'en' ? 'en' : 'ar') as Language;
  const t = i18n.getFixedT(language);
  const direction = isRTLLanguage(language) ? 'rtl' : 'ltr';
  const colors = darkColors;

  useEffect(() => {
    // If the crash happened during start-up, the splash screen would otherwise stay up.
    void SplashScreen.hideAsync();
    logHandled('Screen crashed', error);
  }, [error]);

  const restart = async () => {
    await retry();
    try {
      router.replace('/');
    } catch {
      // The navigator itself crashed: retry() already re-rendered the app.
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background, direction }]}>
      <View style={[styles.icon, { backgroundColor: colors.surfaceMuted }]}>
        <Ionicons name="bandage" size={36} color={colors.accentText} />
      </View>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        {t('crash.title')}
      </Text>
      <Text style={[styles.body, { color: colors.textMuted }]}>{t('crash.message')}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => void restart()}
        style={({ pressed }) => [styles.button, { backgroundColor: colors.primary }, pressed && styles.pressed]}>
        <Text style={[styles.buttonText, { color: colors.onPrimary }]}>{t('crash.restart')}</Text>
      </Pressable>
      {__DEV__ ? (
        <Text style={[styles.detail, { color: colors.textMuted }]} selectable>
          {error.message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  icon: { width: 80, height: 80, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  title: { ...typography.title, textAlign: 'center' },
  body: { ...typography.body, textAlign: 'center' },
  button: {
    minHeight: 52,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    marginTop: spacing.md,
  },
  buttonText: { ...typography.label },
  pressed: { opacity: 0.85 },
  detail: { ...typography.caption, textAlign: 'center' },
});
