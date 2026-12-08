// Installs a `localStorage` global backed by SQLite, so data survives app restarts.
// Works in Expo Go, development builds and web.
import 'expo-sqlite/localStorage/install';

/** Small typed wrapper around localStorage for app preferences. */
export const storage = {
  get(key: string): string | null {
    return localStorage.getItem(key);
  },
  set(key: string, value: string): void {
    localStorage.setItem(key, value);
  },
  remove(key: string): void {
    localStorage.removeItem(key);
  },
};

export const StorageKeys = {
  language: 'dawri.language',
  theme: 'dawri.theme',
  pendingPassword: 'dawri.pendingPassword',
  sounds: 'dawri.sounds',
  vibration: 'dawri.vibration',
  reminders: 'dawri.reminders',
  remindersAsked: 'dawri.remindersAsked',
  onboarded: 'dawri.onboarded',
} as const;
