// Initialise translations before any screen renders.
import '@/i18n';

import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AuthProvider, useAuth } from '@/providers/auth-provider';
import { FeedbackProvider } from '@/providers/feedback-provider';
import { LanguageProvider } from '@/providers/language-provider';
import { OnboardingProvider, useOnboarding } from '@/providers/onboarding-provider';
import { ThemeModeProvider } from '@/providers/theme-provider';
import { useTheme } from '@/theme';

// A crash in any screen shows a friendly "Restart" screen instead of a blank app.
export { CrashScreen as ErrorBoundary } from '@/components/crash-screen';

// Keep the splash screen up until we know who the user is (account or guest).
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <ThemeModeProvider>
      <LanguageProvider>
        <FeedbackProvider>
          <OnboardingProvider>
            <AuthProvider>
              <RootNavigator />
            </AuthProvider>
          </OnboardingProvider>
        </FeedbackProvider>
      </LanguageProvider>
    </ThemeModeProvider>
  );
}

function RootNavigator() {
  const { session, isGuest, guestError, initializing } = useAuth();
  const { dark, colors } = useTheme();
  const { onboarded } = useOnboarding();
  // No session yet and no error = a guest session is being created right now.
  // (On the first launch it starts quietly behind the welcome screens.)
  const startingGuest = onboarded && !initializing && !session && !guestError;

  useEffect(() => {
    if (!initializing && !startingGuest) void SplashScreen.hideAsync();
  }, [initializing, startingGuest]);

  if (initializing) return null;
  if (startingGuest) {
    // Only visible for a moment after signing out (at launch the splash covers it).
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  // Hand our colors to the navigation UI (headers, tab bar, screen backgrounds).
  const base = dark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.background,
      // Headers blend into the screen; the tab bar sets its own colour.
      card: colors.background,
      text: colors.text,
      border: colors.border,
    },
  };

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false }}>
        {/* Account or guest → the app. Sign in / sign up are for guests (switching to an
            existing account) and for when a guest session could not be started. */}
        {/* First launch only: language + 3 welcome slides, then Home as a guest. */}
        <Stack.Protected guard={!onboarded}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={onboarded && !!session}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
        <Stack.Protected guard={onboarded && (!session || isGuest)}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
