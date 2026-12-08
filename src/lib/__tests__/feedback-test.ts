import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Haptics from 'expo-haptics';

import {
  loadFeedbackSounds,
  playFeedback,
  setFeedbackPrefs,
  unloadFeedbackSounds,
} from '../feedback';

jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(() => Promise.resolve()),
  createAudioPlayer: jest.fn(() => ({
    volume: 1,
    seekTo: jest.fn(() => Promise.resolve()),
    play: jest.fn(),
    remove: jest.fn(),
  })),
}));
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
  ImpactFeedbackStyle: { Light: 'light' },
}));

const mockedCreate = createAudioPlayer as jest.Mock;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'info').mockImplementation(() => undefined);
  unloadFeedbackSounds();
  setFeedbackPrefs({ sounds: true, vibration: true });
});

it('preloads all three sounds once, respecting silent mode', async () => {
  await loadFeedbackSounds();
  await loadFeedbackSounds(); // second call reuses them
  expect(mockedCreate).toHaveBeenCalledTimes(3);
  expect(setAudioModeAsync).toHaveBeenCalledWith(
    expect.objectContaining({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }),
  );
});

it('plays the matching sound (from the start) and haptic', async () => {
  await loadFeedbackSounds();
  playFeedback('success');
  await flush();
  const success = mockedCreate.mock.results[0].value;
  expect(success.seekTo).toHaveBeenCalledWith(0);
  expect(success.play).toHaveBeenCalled();
  expect(Haptics.notificationAsync).toHaveBeenCalledWith('success');

  playFeedback('created');
  expect(Haptics.impactAsync).toHaveBeenCalledWith('light');
  playFeedback('error');
  expect(Haptics.notificationAsync).toHaveBeenCalledWith('error');
});

it('does nothing that is switched off', async () => {
  await loadFeedbackSounds();
  setFeedbackPrefs({ sounds: false, vibration: false });
  playFeedback('success');
  await flush();
  expect(mockedCreate.mock.results[0].value.play).not.toHaveBeenCalled();
  expect(Haptics.notificationAsync).not.toHaveBeenCalled();
});

it('never throws when audio or haptics fail', async () => {
  (setAudioModeAsync as jest.Mock).mockRejectedValueOnce(new Error('no audio session'));
  mockedCreate.mockImplementationOnce(() => {
    throw new Error('decoder missing');
  });
  await expect(loadFeedbackSounds()).resolves.toBeUndefined();

  // "success" failed to load: playing it is simply silent.
  (Haptics.notificationAsync as jest.Mock).mockRejectedValueOnce(new Error('no vibrator'));
  expect(() => playFeedback('success')).not.toThrow();

  // A player whose seek fails is caught too.
  const created = mockedCreate.mock.results[1].value;
  created.seekTo.mockRejectedValueOnce(new Error('released'));
  expect(() => playFeedback('created')).not.toThrow();
  await flush();
  expect(console.info).toHaveBeenCalled(); // logged quietly, no warning box
});

it('works before the sounds are loaded (haptic only)', () => {
  expect(() => playFeedback('error')).not.toThrow();
  expect(Haptics.notificationAsync).toHaveBeenCalledWith('error');
});
