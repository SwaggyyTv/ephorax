// 12 Coda locale sulla PWA (02 Coda offline): IndexedDB per outbox e failed_ops, localStorage per la cache letta
// offline (profilo, Timbra). Sul telefono Android vale db.native.ts (SQLite). T-17.
import { createIdbStore, createMemoryStore } from './idb-store';
import type { OfflineStore } from './types';

export function openStore(): OfflineStore {
  return typeof indexedDB !== 'undefined' ? createIdbStore(indexedDB) : createMemoryStore();
}

const PREFIX = 'ephorax.cache.';
const ls = () => (typeof localStorage !== 'undefined' ? localStorage : null);
export const kv = {
  get: async (key: string) => ls()?.getItem(PREFIX + key) ?? null,
  set: async (key: string, value: string) => {
    try {
      ls()?.setItem(PREFIX + key, value);
    } catch {
      // spazio pieno: la cache è solo un aiuto per l'offline
    }
  },
  clear: async () => {
    const s = ls();
    if (!s) return;
    for (const k of Object.keys(s)) if (k.startsWith(PREFIX)) s.removeItem(k);
  },
};
