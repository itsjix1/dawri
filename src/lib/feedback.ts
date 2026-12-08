import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { logHandled } from './log';

/**
 * Sound + vibration for a few meaningful moments only (never on ordinary taps):
 *   success = a task was marked done  → chime   + "success" vibration
 *   created = an asset was created    → soft pop + light tap
 *   error   = saving failed           → low tone + "error" vibration
 *
 * Everything here is best-effort: if audio or haptics fail, we log and carry on.
 */
export type FeedbackCue = 'success' | 'created' | 'error';

const SOURCES: Record<FeedbackCue, number> = {
  success: require('@/assets/sounds/success.wav'),
  created: require('@/assets/sounds/created.wav'),
  error: require('@/assets/sounds/error.wav'),
};

/** Quiet on purpose: these are UI accents, not alerts. */
const VOLUME = 0.6;

const HAPTICS: Record<FeedbackCue, () => Promise<void>> = {
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  created: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  error: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
};

let players: Partial<Record<FeedbackCue, AudioPlayer>> = {};
let prefs = { sounds: true, vibration: true };

/** Called by FeedbackProvider whenever the Settings switches change. */
export function setFeedbackPrefs(next: { sounds: boolean; vibration: boolean }): void {
  prefs = next;
}

/**
 * Loads the sounds once, up front, so they play instantly later.
 * - playsInSilentMode: false → follows the phone's silent switch / ringer mode
 * - mixWithOthers → never pauses the user's music or podcast
 */
export async function loadFeedbackSounds(): Promise<void> {
  try {
    await setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' });
  } catch (e) {
    logHandled('Audio mode not set', e);
  }
  for (const cue of Object.keys(SOURCES) as FeedbackCue[]) {
    if (players[cue]) continue;
    try {
      const player = createAudioPlayer(SOURCES[cue]);
      player.volume = VOLUME;
      players[cue] = player;
    } catch (e) {
      logHandled(`Sound "${cue}" not loaded`, e);
    }
  }
}

/** Frees the sound players (createAudioPlayer does not clean up by itself). */
export function unloadFeedbackSounds(): void {
  for (const player of Object.values(players)) {
    try {
      player.remove();
    } catch {
      // already gone
    }
  }
  players = {};
}

/** Plays the sound and vibration for a moment, if the user has them switched on. */
export function playFeedback(cue: FeedbackCue): void {
  if (prefs.vibration) {
    HAPTICS[cue]().catch((e) => logHandled('Haptics failed', e));
  }
  if (prefs.sounds) {
    const player = players[cue];
    if (!player) return;
    try {
      // Rewind first, so the same sound can play again after it finished.
      player
        .seekTo(0)
        .then(() => player.play())
        .catch((e) => logHandled(`Sound "${cue}" failed`, e));
    } catch (e) {
      logHandled(`Sound "${cue}" failed`, e);
    }
  }
}
