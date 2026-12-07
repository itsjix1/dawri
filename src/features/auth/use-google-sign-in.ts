import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/providers/auth-provider';

import { authErrorMessage } from './errors';

/**
 * Shared by the sign-in and sign-up screens: runs Google sign-in and keeps
 * track of the loading state and a translated error message.
 */
export function useGoogleSignIn(onStart?: () => void) {
  const { t } = useTranslation();
  const { signInWithGoogle } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    onStart?.();
    setError(null);
    setLoading(true);
    try {
      // On success the root layout sees the new session and shows the app.
      // If the user just closed the browser we do nothing.
      await signInWithGoogle();
    } catch (e) {
      setError(authErrorMessage(e, t));
    } finally {
      setLoading(false);
    }
  };

  return { start, loading, error };
}
