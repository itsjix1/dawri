import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import { storage, StorageKeys } from '@/lib/storage';

import ar from './locales/ar.json';
import en from './locales/en.json';

export type Language = 'ar' | 'en';
export const LANGUAGES: Language[] = ['ar', 'en'];

export function isRTLLanguage(lang: Language): boolean {
  return lang === 'ar';
}

function isLanguage(value: unknown): value is Language {
  return value === 'ar' || value === 'en';
}

/**
 * Picks the starting language:
 * 1. the language the user chose before (saved on the device), otherwise
 * 2. the phone's language if it's Arabic, otherwise
 * 3. English.
 */
export function getInitialLanguage(): Language {
  const saved = storage.get(StorageKeys.language);
  if (isLanguage(saved)) return saved;
  const deviceLang = getLocales()[0]?.languageCode;
  return deviceLang === 'ar' ? 'ar' : 'en';
}

// eslint-disable-next-line import/no-named-as-default-member -- standard i18next setup
i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ar: { translation: ar },
  },
  lng: getInitialLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false }, // React already escapes text
});

export default i18n;
