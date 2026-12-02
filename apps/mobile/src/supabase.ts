// Client Supabase dell'app (02 Stack, 15 Sessione mobile). Chiavi pubbliche da EXPO_PUBLIC_*: mai la service role.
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

export const supabase = createClient(url || 'http://localhost:54321', anon || 'anon', {
  auth: {
    storage: authStorageFor(Platform.OS === 'web' ? 'web' : Platform.OS === 'ios' ? 'ios' : 'android', backends()),
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: Platform.OS === 'web',
  },
});
