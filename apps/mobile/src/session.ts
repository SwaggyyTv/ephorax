// 15 Sessione mobile: token in expo-secure-store su Android, storage del browser sul web; mai AsyncStorage.
import { notImplemented } from './notimpl';

export interface AuthStorage {
  getItem(key: string): Promise<string | null> | string | null;
  setItem(key: string, value: string): Promise<void> | void;
  removeItem(key: string): Promise<void> | void;
}

export interface StorageBackends {
  secureStore: {
    getItemAsync(k: string): Promise<string | null>;
    setItemAsync(k: string, v: string): Promise<void>;
    deleteItemAsync(k: string): Promise<void>;
  };
  webStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
}

/** Storage passato a createClient di supabase-js come auth.storage. */
export function authStorageFor(_os: 'android' | 'ios' | 'web', _backends: StorageBackends): AuthStorage {
  return notImplemented('authStorageFor');
}
