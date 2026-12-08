import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';

import {
  handleAuthCallbackUrl,
  isGuestUser,
  signInWithGoogle as signInWithGoogleApi,
  startGuestSession,
} from '@/features/auth/api';
import { loadOwnProfile, updateProfile as updateProfileApi } from '@/features/profile/api';
import type { Profile, ProfileUpdate } from '@/features/profile/types';
import type { Language } from '@/i18n';
import { supabase } from '@/lib/supabase';
import { useLanguage } from '@/providers/language-provider';
import { logHandled } from '@/lib/log';

type SignUpInput = { email: string; password: string; fullName: string; language: Language };

/** loading = still fetching · ready = `profile` is set · error = see `profileError` */
export type ProfileStatus = 'loading' | 'ready' | 'error';

type AuthContextValue = {
  /** null only for a moment at first launch / after sign-out, while a guest session starts */
  session: Session | null;
  /** true = using the app without an account (Supabase anonymous user) */
  isGuest: boolean;
  /** Why the guest session could not start (e.g. no internet), or null */
  guestError: unknown;
  /** Try starting the guest session again after `guestError` */
  retryGuest: () => void;
  profile: Profile | null;
  profileStatus: ProfileStatus;
  /** The last error from loading the profile (only when profileStatus is 'error'). */
  profileError: unknown;
  /** Try loading the profile again after an error. */
  retryProfile: () => void;
  /** true until we know whether a saved session exists */
  initializing: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  /** Opens Google sign-in. Resolves false if the user closed the browser. */
  signInWithGoogle: () => Promise<boolean>;
  /** Returns true when the user must confirm their email before signing in. */
  signUp: (input: SignUpInput) => Promise<{ needsConfirmation: boolean }>;
  signOut: () => Promise<void>;
  updateProfile: (changes: ProfileUpdate) => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [loadedProfile, setProfile] = useState<Profile | null>(null);
  const [initializing, setInitializing] = useState(true);
  const { language } = useLanguage();

  const userId = session?.user.id ?? null;
  // Only expose a profile that belongs to the current user (hides stale data after sign-out).
  const profile = loadedProfile?.id === userId ? loadedProfile : null;

  useEffect(() => {
    // 1. Restore a saved session (if the user logged in before).
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setInitializing(false);
    });

    // 2. Keep `session` in sync with sign-in, sign-out and token refreshes.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // Guest mode: with no session (first launch, or after signing out), silently create
  // an anonymous one so the app opens straight to Home and RLS keeps working.
  const [guestError, setGuestError] = useState<unknown>(null);
  const startingGuest = useRef(false);
  useEffect(() => {
    if (initializing || session || guestError || startingGuest.current) return;
    startingGuest.current = true;
    startGuestSession(language)
      .catch((e) => {
        logHandled('Could not start guest session', e);
        setGuestError(e ?? new Error('Guest sign-in failed'));
      })
      .finally(() => {
        startingGuest.current = false;
      });
  }, [initializing, session, guestError, language]);
  const retryGuest = useCallback(() => setGuestError(null), []);

  // Email links (e.g. "confirm your new email") open the app at auth/callback?code=...
  useEffect(() => {
    void Linking.getInitialURL().then((url) => {
      if (url) void handleAuthCallbackUrl(url);
    });
    const sub = Linking.addEventListener('url', ({ url }) => void handleAuthCallbackUrl(url));
    return () => sub.remove();
  }, []);

  // Every retry bumps `attempt`, which re-runs the loading effect below.
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState<{ userId: string; attempt: number; error: unknown } | null>(
    null,
  );
  // An error only counts for the current user and the current attempt, so a retry
  // immediately goes back to "loading".
  const profileError =
    failure && failure.userId === userId && failure.attempt === attempt ? failure.error : null;
  const profileStatus: ProfileStatus = profile ? 'ready' : profileError ? 'error' : 'loading';

  // Load the profile (name, role, …) whenever the logged-in user changes or on retry.
  // Before this fix an error was only logged, so the Home spinner never stopped.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    loadOwnProfile()
      .then((p) => {
        if (!cancelled) setProfile(p);
      })
      .catch((e) => {
        if (cancelled) return;
        logHandled('Could not load profile', e);
        setFailure({ userId, attempt, error: e });
      });
    return () => {
      cancelled = true;
    };
  }, [userId, attempt]);

  const retryProfile = useCallback(() => setAttempt((a) => a + 1), []);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }, []);

  const signUp = useCallback(async ({ email, password, fullName, language }: SignUpInput) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      // Read by the `handle_new_user` database trigger to fill in the profile.
      options: { data: { full_name: fullName, preferred_language: language } },
    });
    if (error) throw error;
    // With "Confirm email" ON in Supabase, there is no session until the link is clicked.
    return { needsConfirmation: !data.session };
  }, []);

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!userId) return;
    setProfile(await loadOwnProfile());
  }, [userId]);

  const updateProfile = useCallback(
    async (changes: ProfileUpdate) => {
      if (!userId) return;
      setProfile(await updateProfileApi(userId, changes));
    },
    [userId],
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        isGuest: isGuestUser(session?.user),
        guestError: session ? null : guestError,
        retryGuest,
        profile,
        profileStatus,
        profileError,
        retryProfile,
        initializing,
        signIn,
        signInWithGoogle: signInWithGoogleApi,
        signUp,
        signOut,
        updateProfile,
        refreshProfile,
      }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
