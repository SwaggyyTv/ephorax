// 02 Coda offline sulla PWA: stesso OfflineStore su IndexedDB; 12: storage persistente al primo avvio. T-17, TC-329.
// IndexedDB con la sua API, senza librerie: due object store, `outbox` (chiave client_op_id, indice per profilo) e
// `failed_ops`. Stessa semantica dello store SQLite del telefono (db.ts) e di quello in memoria qui sotto.
import type { FailedOp, OfflineStore, OutboxRow } from './types';

const OUTBOX = 'outbox';
const FAILED = 'failed_ops';

const req = <T>(r: IDBRequest<T>) =>
  new Promise<T>((ok, ko) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
const done = (tx: IDBTransaction) =>
  new Promise<void>((ok, ko) => {
    tx.oncomplete = () => ok();
    tx.onerror = () => ko(tx.error);
    tx.onabort = () => ko(tx.error);
  });

const byCreated = (a: OutboxRow, b: OutboxRow) =>
  a.created_at - b.created_at || (a.client_op_id < b.client_op_id ? -1 : 1);

export function createIdbStore(idb: IDBFactory, dbName = 'ephorax-offline'): OfflineStore {
  let opened: Promise<IDBDatabase> | null = null;
  const db = () =>
    (opened ??= new Promise<IDBDatabase>((ok, ko) => {
      const r = idb.open(dbName, 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        const o = d.createObjectStore(OUTBOX, { keyPath: 'client_op_id' });
        o.createIndex('profile_id', 'profile_id');
        d.createObjectStore(FAILED, { keyPath: 'client_op_id' });
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
    }));
  async function write(names: string[], fn: (tx: IDBTransaction) => void): Promise<void> {
    const tx = (await db()).transaction(names, 'readwrite');
    fn(tx);
    await done(tx);
  }
  async function list(profileId: string): Promise<OutboxRow[]> {
    const tx = (await db()).transaction(OUTBOX, 'readonly');
    const rows = await req(tx.objectStore(OUTBOX).index('profile_id').getAll(profileId) as IDBRequest<OutboxRow[]>);
    return rows.sort(byCreated);
  }
  return {
    put: (row) => write([OUTBOX], (tx) => void tx.objectStore(OUTBOX).put(row)),
    list,
    async update(id, patch) {
      await write([OUTBOX], (tx) => {
        const s = tx.objectStore(OUTBOX);
        const g = s.get(id);
        g.onsuccess = () => {
          if (g.result) s.put({ ...(g.result as OutboxRow), ...patch });
        };
      });
    },
    remove: (id) => write([OUTBOX], (tx) => void tx.objectStore(OUTBOX).delete(id)),
    addFailed: (op) => write([FAILED], (tx) => void tx.objectStore(FAILED).put(op)),
    async listFailed() {
      const tx = (await db()).transaction(FAILED, 'readonly');
      const rows = await req(tx.objectStore(FAILED).getAll() as IDBRequest<FailedOp[]>);
      return rows.sort((a, b) => a.failed_at - b.failed_at);
    },
    count: async (profileId) => (await list(profileId)).length,
    clearAll: () =>
      write([OUTBOX, FAILED], (tx) => {
        tx.objectStore(OUTBOX).clear();
        tx.objectStore(FAILED).clear();
      }),
  };
}

/** Store in memoria con la semantica dello store SQLite: riferimento per il test di parità. */
export function createMemoryStore(): OfflineStore {
  const outbox = new Map<string, OutboxRow>();
  const failed = new Map<string, FailedOp>();
  const list = async (profileId: string) =>
    [...outbox.values()]
      .filter((r) => r.profile_id === profileId)
      .map((r) => ({ ...r }))
      .sort(byCreated);
  return {
    put: async (row) => void outbox.set(row.client_op_id, { ...row }),
    list,
    update: async (id, patch) => {
      const r = outbox.get(id);
      if (r) outbox.set(id, { ...r, ...patch });
    },
    remove: async (id) => void outbox.delete(id),
    addFailed: async (op) => void failed.set(op.client_op_id, { ...op }),
    listFailed: async () => [...failed.values()].sort((a, b) => a.failed_at - b.failed_at),
    count: async (profileId) => (await list(profileId)).length,
    clearAll: async () => {
      outbox.clear();
      failed.clear();
    },
  };
}

/** Al primo avvio chiede navigator.storage.persist() una sola volta; ritorna l'esito. */
export async function requestPersistentStorage(
  nav: { storage?: { persist?: () => Promise<boolean> } },
  flags: { get(): boolean; set(v: boolean): void },
): Promise<boolean> {
  if (flags.get() || !nav.storage?.persist) return false;
  flags.set(true);
  try {
    return await nav.storage.persist();
  } catch {
    // il browser lo nega: l'app funziona lo stesso, la coda si svuota appena c'è rete (12)
    return false;
  }
}
