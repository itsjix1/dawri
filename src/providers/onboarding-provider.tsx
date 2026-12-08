import { createContext, useContext, useState, type PropsWithChildren } from 'react';

import { storage, StorageKeys } from '@/lib/storage';

type OnboardingContextValue = {
  /** false only on the very first launch, until the welcome screens are finished or skipped. */
  onboarded: boolean;
  finishOnboarding: () => void;
};

const OnboardingContext = createContext<OnboardingContextValue | null>(null);

/** Remembers on this phone whether the welcome screens were already shown. */
export function OnboardingProvider({ children }: PropsWithChildren) {
  const [onboarded, setOnboarded] = useState(() => storage.get(StorageKeys.onboarded) === '1');
  const finishOnboarding = () => {
    storage.set(StorageKeys.onboarded, '1');
    setOnboarded(true);
  };
  return <OnboardingContext.Provider value={{ onboarded, finishOnboarding }}>{children}</OnboardingContext.Provider>;
}

export function useOnboarding(): OnboardingContextValue {
  const value = useContext(OnboardingContext);
  if (!value) throw new Error('useOnboarding must be used inside <OnboardingProvider>');
  return value;
}
