import { LocaleProvider } from 'expo-router';
import { createContext, useContext, useState, type PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';

import i18n, { getInitialLanguage, isRTLLanguage, type Language } from '@/i18n';
import { storage, StorageKeys } from '@/lib/storage';

type LanguageContextValue = {
  language: Language;
  isRTL: boolean;
  setLanguage: (lang: Language) => void;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

/**
 * Owns the current language and layout direction.
 *
 * How RTL works here (and why it works in Expo Go):
 * - The root <View> gets `direction: 'rtl' | 'ltr'`. React Native's layout engine
 *   then mirrors every row, margin/padding "start"/"end", and absolute "start"/"end"
 *   position below it — no app reload needed.
 * - Expo Router's <LocaleProvider> mirrors navigation UI (headers, back arrow,
 *   swipe-back gesture).
 * - Text alignment is handled by <AppText>/<TextField>, which read `isRTL`.
 * We do NOT use I18nManager.forceRTL(): it needs an app restart and Expo Go
 * ignores it.
 */
export function LanguageProvider({ children }: PropsWithChildren) {
  const [language, setLanguageState] = useState<Language>(getInitialLanguage);
  const isRTL = isRTLLanguage(language);

  const setLanguage = (lang: Language) => {
    storage.set(StorageKeys.language, lang);
    void i18n.changeLanguage(lang);
    setLanguageState(lang);
  };

  const direction = isRTL ? 'rtl' : 'ltr';

  return (
    <LanguageContext.Provider value={{ language, isRTL, setLanguage }}>
      <LocaleProvider direction={direction}>
        <View style={[styles.root, { direction }]}>{children}</View>
      </LocaleProvider>
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside <LanguageProvider>');
  return ctx;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
