import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';

import {
  loadFeedbackSounds,
  playFeedback,
  setFeedbackPrefs,
  unloadFeedbackSounds,
  type FeedbackCue,
} from '@/lib/feedback';
import { storage, StorageKeys } from '@/lib/storage';

type FeedbackContextValue = {
  soundsOn: boolean;
  vibrationOn: boolean;
  setSoundsOn: (on: boolean) => void;
  setVibrationOn: (on: boolean) => void;
  /** Sound + vibration for a meaningful moment (task done, asset created, error). */
  play: (cue: FeedbackCue) => void;
};

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

/** Both are ON unless the user switched them off before (saved on this phone). */
function readSetting(key: string): boolean {
  return storage.get(key) !== 'off';
}

export function FeedbackProvider({ children }: PropsWithChildren) {
  const [soundsOn, setSounds] = useState(() => readSetting(StorageKeys.sounds));
  const [vibrationOn, setVibration] = useState(() => readSetting(StorageKeys.vibration));

  // Preload the sounds once, when the app starts.
  useEffect(() => {
    void loadFeedbackSounds();
    return unloadFeedbackSounds;
  }, []);

  // Keep playFeedback() in step with the saved choices from the first render.
  useEffect(() => {
    setFeedbackPrefs({ sounds: soundsOn, vibration: vibrationOn });
  }, [soundsOn, vibrationOn]);

  // The setters also update playFeedback() right away, so a sample can play immediately.
  const setSoundsOn = (on: boolean) => {
    storage.set(StorageKeys.sounds, on ? 'on' : 'off');
    setFeedbackPrefs({ sounds: on, vibration: vibrationOn });
    setSounds(on);
  };
  const setVibrationOn = (on: boolean) => {
    storage.set(StorageKeys.vibration, on ? 'on' : 'off');
    setFeedbackPrefs({ sounds: soundsOn, vibration: on });
    setVibration(on);
  };

  return (
    <FeedbackContext.Provider
      value={{ soundsOn, vibrationOn, setSoundsOn, setVibrationOn, play: playFeedback }}>
      {children}
    </FeedbackContext.Provider>
  );
}

export function useFeedback(): FeedbackContextValue {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error('useFeedback must be used inside <FeedbackProvider>');
  return ctx;
}
