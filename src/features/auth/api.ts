import type { User } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { run } from '@/lib/request';
import { storage, StorageKeys } from '@/lib/storage';
import { supabase } from '@/lib/supabase';

import { callbackParams, readCallback, withTimeout } from './callback';
import { OAUTH_CALLBACK_PATH } from './constants';


/** How long we wait for Supabase to turn the one-time code into a session. */
const EXCHANGE_TIMEOUT_MS = 20_000;

/**
 * The URL Supabase redirects to after Google sign-in or an email link. It must be in
 * Supabase's "Redirect URLs" allow list.
 *   Expo Go:     exp://192.168.0.102:8082/--/auth/callback  (IP and port change!)
 *   Allow list:  exp://** and dawri://**  (Authentication → URL Configuration)
 *   APK / build: dawri://auth/callback
 */
export function getOAuthRedirectUrl(): string {
  return Linking.createURL(OAUTH_CALLBACK_PATH);
}

/** An error with a Supabase-style `code` (e.g. `identity_already_exists`). */
export class AuthFlowError extends Error {
  constructor(
    message: string,
    public code: string,
  ) {
    super(message);
    this.name = 'AuthFlowError';
  }
}

// True while our own browser flow is reading the callback URL, so the global
// deep-link listener (see AuthProvider) does not use the same one-time code twice.
let browserFlowActive = false;
export function isBrowserFlowActive(): boolean {
  return browserFlowActive;
}

/**
 * Opens a Supabase OAuth page in an in-app browser and finishes it with PKCE:
 * 1. `getUrl` asks Supabase for the Google page URL (it also stores a secret
 *    "code verifier" on this device).
 * 2. The user picks a Google account. Google → Supabase → back to `redirectTo?code=...`.
 * 3. Exchange the one-time code (plus the verifier) for a session.
 * Returns false if the user closed the browser.
 *
 * If the browser keeps loading after choosing an account, Supabase did not accept
 * `redirectTo` and sent the browser to its "Site URL" instead, which the phone
 * cannot open. Add `exp://**` (Expo Go) and `dawri://**` (APK) to Supabase →
 * Authentication → URL Configuration → Redirect URLs. See RELEASE_CHECKLIST.md.
 */
async function runBrowserFlow(getUrl: (redirectTo: string) => Promise<string>): Promise<boolean> {
  const redirectTo = getOAuthRedirectUrl();
  if (__DEV__) {
    // Handy while developing: this exact URL must match the Redirect URLs allow list.
    console.info('[auth] Google redirect URL:', redirectTo);
  }
  const url = await getUrl(redirectTo);

  browserFlowActive = true;
  try {
    const result = await WebBrowser.openAuthSessionAsync(url, redirectTo);
    // cancel / dismiss: the user closed the browser (or pressed back).
    if (result.type !== 'success') return false;

    const callback = readCallback(result.url);
    // "access_denied": the user pressed Cancel on Google's page. Treat like closing it.
    if (callback.kind === 'error' && callback.code === 'access_denied') return false;
    if (callback.kind === 'error') throw new AuthFlowError(callback.message, callback.code);

    const { error } = await withTimeout(
      supabase.auth.exchangeCodeForSession(callback.code),
      EXCHANGE_TIMEOUT_MS,
      () => new AuthFlowError('Sign-in timed out', 'timeout'),
    );
    if (error) throw error;
    return true;
  } finally {
    browserFlowActive = false;
  }
}

/** Signs in to an existing Google account (or creates a new, empty Dawri account). */
export function signInWithGoogle(): Promise<boolean> {
  return runBrowserFlow(async (redirectTo) => {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: true, // we open the browser ourselves
        queryParams: { prompt: 'select_account' }, // always let the user pick an account
      },
    });
    if (error) throw error;
    return data.url;
  });
}

// ---------------------------------------------------------------------------------
// Guest mode
// ---------------------------------------------------------------------------------

/** Creates a guest session (a real user with no email). Needs "Anonymous sign-ins" ON. */
export async function startGuestSession(language: string): Promise<void> {
  const { error } = await supabase.auth.signInAnonymously({
    // Read by the `handle_new_user` trigger.
    options: { data: { preferred_language: language } },
  });
  if (error) throw error;
}

export function isGuestUser(user: User | null | undefined): boolean {
  return user?.is_anonymous === true;
}

/** After an upgrade: get a fresh token (no longer "anonymous") and fill the profile. */
async function afterUpgrade(): Promise<void> {
  const { error } = await supabase.auth.refreshSession();
  if (error) throw error;
  await run(supabase.rpc('sync_profile_from_account'));
}

/**
 * Upgrade, Google: links a Google account to the CURRENT guest user, so the user id
 * (and all their assets and tasks) stay the same. Needs "Manual linking" ON.
 * Throws AuthFlowError `identity_already_exists` if that Google account already
 * belongs to another Dawri user. Returns false if the user closed the browser.
 */
export async function linkGoogle(): Promise<boolean> {
  const linked = await runBrowserFlow(async (redirectTo) => {
    const { data, error } = await supabase.auth.linkIdentity({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
    });
    if (error) throw error;
    return data.url;
  });
  if (linked) await afterUpgrade();
  return linked;
}

/**
 * Upgrade, email step 1: adds an email to the guest user. Supabase emails a link;
 * the email only counts once it is opened. Throws `email_exists` if another account
 * already uses it. Returns true if the email was applied at once (no confirmation needed).
 */
export async function addEmailToGuest(email: string, fullName: string): Promise<boolean> {
  const { data, error } = await supabase.auth.updateUser(
    { email, data: { full_name: fullName } },
    { emailRedirectTo: getOAuthRedirectUrl() },
  );
  if (error) throw error;
  const user = data.user;
  // Remember that this user still has to choose a password (survives app restarts).
  storage.set(StorageKeys.pendingPassword, user.id);
  return !!user.email && user.email.toLowerCase() === email.toLowerCase() && !user.new_email;
}

/** Fresh user data from the server (the saved session can be out of date). */
export async function fetchCurrentUser(): Promise<User | null> {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  return data.user;
}

/** Upgrade, email step 2 (after the link was opened): set the password and finish. */
export async function finishEmailUpgrade(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
  storage.remove(StorageKeys.pendingPassword);
  await afterUpgrade();
}

/** Is this user half-way through the email upgrade (email added, no password yet)? */
export function hasPendingPassword(user: User | null | undefined): boolean {
  return !!user && storage.get(StorageKeys.pendingPassword) === user.id;
}

/**
 * Handles an `auth/callback?code=...` link that opened the app from an email
 * (e.g. "confirm your new email"). Our own browser flows read their callback
 * themselves, so this skips while one is running.
 */
export async function handleAuthCallbackUrl(url: string): Promise<void> {
  if (!url.includes(OAUTH_CALLBACK_PATH) || browserFlowActive) return;
  const params = callbackParams(url);
  if (!params.code) return;
  const { error } = await supabase.auth.exchangeCodeForSession(params.code);
  // The email is already confirmed on the server when the link opens; a failed
  // exchange (old link, other device) only means we keep the current session.
  if (error && __DEV__) console.info('[auth] Email link code not used:', error.message);
}

/**
 * Deletes the signed-in user's account and all their data, on the server, with
 * `delete_my_account()` (it can only ever delete the caller). Then forgets the
 * session on this phone. The app then starts a fresh guest session.
 */
export async function deleteMyAccount(): Promise<void> {
  await run(supabase.rpc('delete_my_account'));
  storage.remove(StorageKeys.pendingPassword);
  storage.remove(StorageKeys.remindersAsked);
  // The account no longer exists on the server, so only clear it locally.
  await supabase.auth.signOut({ scope: 'local' });
}
