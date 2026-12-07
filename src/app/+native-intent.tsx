import { OAUTH_CALLBACK_PATH } from '@/features/auth/constants';

/**
 * Runs for every deep link that opens the app, before Expo Router navigates.
 *
 * After Google sign-in, the browser sends the user to `.../auth/callback?code=...`.
 * `signInWithGoogle()` already reads that URL, so there is no screen for it:
 * we tell the router to stay where it is (or go home if the link started the app).
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  try {
    if (path.includes(OAUTH_CALLBACK_PATH)) {
      return initial ? '/' : null;
    }
    return path;
  } catch {
    return '/';
  }
}
