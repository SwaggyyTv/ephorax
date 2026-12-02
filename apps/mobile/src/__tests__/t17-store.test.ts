// T-17: store della PWA su IndexedDB con gli stessi risultati dello store del telefono (docs/13 TC-329; 02 Coda offline; 12).
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, test, vi } from 'vitest';
import { createIdbStore, createMemoryStore, requestPersistentStorage } from '../offline/idb-store';
import type { OfflineStore, OutboxRow } from '../offline/types';

const r = (id: string, profile: string, at: number): OutboxRow => ({
  client_op_id: id,
  profile_id: profile,
  shift_id: 's3',
  rpc: 'punch_in',
  params: { p_client_op_id: id },
  file_uri: null,
  created_at: at,
  attempts: 0,
  last_error: null,
});

async function script(s: OfflineStore) {
  await s.put(r('c', 'mp', 3));
  await s.put(r('a', 'mp', 1));
  await s.put(r('l', 'lt', 2));
  await s.put(r('b', 'mp', 2));
  await s.update('a', { attempts: 2, last_error: 'network' });
  await s.remove('c');
  await s.addFailed({
    client_op_id: 'z',
    rpc: 'punch_in',
    params: {},
    error_code: 'MONTH_CLOSED',
    failed_at: 9,
    seen: false,
  });
  const out = {
    marco: (await s.list('mp')).map((x) => [x.client_op_id, x.attempts, x.last_error]),
    luca: await s.count('lt'),
    failed: (await s.listFailed()).map((f) => f.error_code),
  };
  await s.clearAll();
  return { ...out, afterClear: [await s.count('mp'), await s.count('lt'), (await s.listFailed()).length] };
}

describe('T-17 store IndexedDB', () => {
  test('TC-329 [T-17] stesse operazioni, stessi risultati dello store di riferimento', async () => {
    const idb = await script(createIdbStore(new IDBFactory(), 'ephorax-test'));
    const ref = await script(createMemoryStore());
    expect(idb).toEqual(ref);
    expect(idb.marco).toEqual([
      ['a', 2, 'network'],
      ['b', 0, null],
    ]);
    expect(idb.afterClear).toEqual([0, 0, 0]);
  });

  test('TC-329 [T-17] i dati restano dopo la riapertura del database', async () => {
    const f = new IDBFactory();
    await createIdbStore(f, 'ephorax-reopen').put(r('a', 'mp', 1));
    expect(await createIdbStore(f, 'ephorax-reopen').count('mp')).toBe(1);
  });

  test('TC-329 [T-17] navigator.storage.persist() chiesto al primo avvio, una volta sola (12)', async () => {
    const persist = vi.fn(async () => true);
    let asked = false;
    const flags = { get: () => asked, set: (v: boolean) => void (asked = v) };
    expect(await requestPersistentStorage({ storage: { persist } }, flags)).toBe(true);
    await requestPersistentStorage({ storage: { persist } }, flags);
    expect(persist).toHaveBeenCalledTimes(1);
  });

  test("TC-329 [T-17] browser senza storage.persist: l'app funziona lo stesso", async () => {
    let asked = false;
    await expect(requestPersistentStorage({}, { get: () => asked, set: (v) => void (asked = v) })).resolves.toBe(false);
  });
});
