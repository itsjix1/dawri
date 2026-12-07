import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { supabase } from '@/lib/supabase';

import { OAUTH_CALLBACK_PATH } from './constants';

/**
 * The URL Supabase redirects to after Google sign-in. It must be in Supabase's
 * "Redirect URLs" allow list.
 *   Expo Go:     exp://192.168.1.20:8081/--/auth/callback  (changes with your Wi-Fi IP)
 *   APK / build: dawri://auth/callback
 */
export function getOAuthRedirectUrl(): string {
  return Linking.createURL(OAUTH_CALLBACK_PATH);
}

/** Reads `a=1&b=2` into an object. Used for both `?query` and `#fragment`. */
function parseParams(part: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!part) return out;
  for (const pair of part.split('&')) {
    const [key, value = ''] = pair.split('=');
    if (key) out[decodeURIComponent(key)] = decodeURIComponent(value.replace(/\+/g, ' '));
  }
  return out;
}

/**
 * Signs in with Google using Supabase OAuth + PKCE:
 * 1. Ask Supabase for the Google sign-in page URL (it also stores a secret
 *    "code verifier" on this device).
 * 2. Open that page in an in-app browser. The user picks a Google account.
 * 3. Google → Supabase → back to the app at `redirectTo?code=...`.
 * 4. Exchange the one-time code (plus the verifier) for a Supabase session.
 *
 * Returns false if the user closed the browser. Throws on any other error.
 */
export async function signInWithGoogle(): Promise<boolean> {
  const redirectTo = getOAuthRedirectUrl();

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: true, // we open the browser ourselves below
      queryParams: { prompt: 'select_account' }, // always let the user pick an account
    },
  });
  if (error) throw error;

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return false; // cancelled or dismissed

  const [beforeHash, fragment] = result.url.split('#');
  const params = { ...parseParams(fragment), ...parseParams(beforeHash.split('?')[1]) };

  if (params.error) {
    throw new Error(params.error_description || params.error);
  }
  if (!params.code) {
    throw new Error('No authorization code returned');
  }

  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(params.code);
  if (exchangeError) throw exchangeError;
  return true;
}
