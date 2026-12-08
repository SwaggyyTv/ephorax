// Client Supabase dell'app (02 Stack, 15 Sessione mobile). Chiavi pubbliche da EXPO_PUBLIC_*: mai la service role.
import { authRedirect, NO_AUTH_LINK, parseAuthLink, type AuthLink } from '@ephorax/shared';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import { authStorageFor, type StorageBackends } from './session';

function backends(): StorageBackends {
  const webStorage: StorageBackends['webStorage'] =
    typeof localStorage !== 'undefined'
      ? localStorage
      : { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  // expo-secure-store non esiste sul web (02): si carica solo su Android
  const secureStore: StorageBackends['secureStore'] =
    Platform.OS === 'web'
      ? { getItemAsync: async () => null, setItemAsync: async () => {}, deleteItemAsync: async () => {} }
      : // eslint-disable-next-line @typescript-eslint/no-require-imports
        (require('expo-secure-store') as StorageBackends['secureStore']);
  return { webStorage, secureStore };
}

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

// D-77: il link dell'email (invito o reset) si legge prima che supabase-js tolga il frammento dall'indirizzo
export const authLink: AuthLink =
  Platform.OS === 'web' && typeof window !== 'undefined'
    ? parseAuthLink(window.location.hash, window.location.search)
    : NO_AUTH_LINK;

/** D-77: il link di "Password dimenticata?" torna alla PWA (anche dall'APK, che i link non li apre). */
export function recoveryRedirect(): string | undefined {
  const base = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : process.env.EXPO_PUBLIC_APP_URL;
  return base ? authRedirect(base, 'recovery') : undefined;
}

export const supabase = createClient(url || 'http://localhost:54321', anon || 'anon', {
  auth: {
    storage: authStorageFor(Platform.OS === 'web' ? 'web' : Platform.OS === 'ios' ? 'ios' : 'android', backends()),
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: Platform.OS === 'web',
  },
});
