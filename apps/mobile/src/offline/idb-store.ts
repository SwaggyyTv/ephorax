// 02 Coda offline sulla PWA: stesso OfflineStore su IndexedDB; 12: storage persistente al primo avvio.
import { notImplemented } from '../notimpl';
import type { OfflineStore } from './types';

export function createIdbStore(_idb: IDBFactory, _dbName?: string): OfflineStore {
  return notImplemented('createIdbStore');
}

/** Store in memoria con la semantica dello store SQLite: riferimento per il test di parità. */
export function createMemoryStore(): OfflineStore {
  return notImplemented('createMemoryStore');
}

/** Al primo avvio chiede navigator.storage.persist() una sola volta; ritorna l'esito. */
export function requestPersistentStorage(
  _nav: { storage?: { persist?: () => Promise<boolean> } },
  _flags: { get(): boolean; set(v: boolean): void },
): Promise<boolean> {
  return notImplemented('requestPersistentStorage');
}
