import { createContext, useContext, useState, type PropsWithChildren } from 'react';

import { storage, StorageKeys } from '@/lib/storage';

export type ThemeMode = 'dark' | 'light';
export const THEME_MODES: ThemeMode[] = ['dark', 'light'];

type ThemeModeContextValue = {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
};

const ThemeModeContext = createContext<ThemeModeContextValue | null>(null);

function getInitialMode(): ThemeMode {
  // Dark is the default look; light only if the user picked it before.
  return storage.get(StorageKeys.theme) === 'light' ? 'light' : 'dark';
}

/** Remembers whether the user wants the dark or the light theme. */
export function ThemeModeProvider({ children }: PropsWithChildren) {
  const [mode, setModeState] = useState<ThemeMode>(getInitialMode);

  const setMode = (next: ThemeMode) => {
    storage.set(StorageKeys.theme, next);
    setModeState(next);
  };

  return <ThemeModeContext.Provider value={{ mode, setMode }}>{children}</ThemeModeContext.Provider>;
}

export function useThemeMode(): ThemeModeContextValue {
  const ctx = useContext(ThemeModeContext);
  if (!ctx) throw new Error('useThemeMode must be used inside <ThemeModeProvider>');
  return ctx;
}
