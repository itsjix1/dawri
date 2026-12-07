// Must come first: provides the `localStorage` global the client uses to keep you logged in.
import 'expo-sqlite/localStorage/install';

import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    'Missing Supabase config. Copy .env.example to .env, fill in your project URL and ' +
      'publishable key, then restart with `npx expo start --clear`.',
  );
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    storage: localStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false, // there is no browser URL on a phone
    // PKCE: Google sign-in returns a one-time `code` (not tokens) in the redirect URL,
    // which only this device can exchange, because it holds the secret "code verifier".
    flowType: 'pkce',
  },
});

// Only refresh the login token while the app is open (saves battery, avoids errors).
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      void supabase.auth.startAutoRefresh();
    } else {
      void supabase.auth.stopAutoRefresh();
    }
  });
}
