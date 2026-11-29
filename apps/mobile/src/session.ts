// 15 Sessione mobile: token in expo-secure-store su Android, storage del browser sul web; mai AsyncStorage.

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

/** Storage passato a createClient di supabase-js come auth.storage (TC-426). */
export function authStorageFor(os: 'android' | 'ios' | 'web', b: StorageBackends): AuthStorage {
  if (os === 'web')
    return {
      getItem: (k) => b.webStorage.getItem(k),
      setItem: (k, v) => b.webStorage.setItem(k, v),
      removeItem: (k) => b.webStorage.removeItem(k),
    };
  return {
    getItem: (k) => b.secureStore.getItemAsync(k),
    setItem: (k, v) => b.secureStore.setItemAsync(k, v),
    removeItem: (k) => b.secureStore.deleteItemAsync(k),
  };
}
