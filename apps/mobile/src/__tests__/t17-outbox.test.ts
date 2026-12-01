// T-17: coda offline lato telefono (docs/13 TC-325, TC-326, TC-328; docs/12 Coda locale regole 1, 4, 5, 7, 8; 08 M-01).
import { describe, expect, test, vi } from 'vitest';
import { createMemoryStore } from '../offline/idb-store';
import { createSync, logout, retryDelayMs } from '../offline/sync';
import type { OutboxRow, QueuedRpc, RpcOutcome } from '../offline/types';

const MARCO = 'mp';
const LUCA = 'lt';
const S3 = 's3';
const T0 = Date.UTC(2026, 10, 26, 10, 0);

const row = (
  id: string,
  profile: string,
  rpc: QueuedRpc,
  at: number,
  shift: string | null = S3,
): Omit<OutboxRow, 'attempts' | 'last_error'> => ({
  client_op_id: id,
  profile_id: profile,
  shift_id: shift,
  rpc,
  params: { p_client_op_id: id, p_shift_id: shift, p_device_at: new Date(at).toISOString() },
  file_uri: null,
  created_at: at,
});

function harness(answers: RpcOutcome[] = [], opts: { profile?: string; inWindow?: boolean } = {}) {
  const store = createMemoryStore();
  const calls: { name: QueuedRpc; params: Record<string, unknown> }[] = [];
  let now = T0;
  const rpc = vi.fn(async (name: QueuedRpc, params: Record<string, unknown>) => {
    calls.push({ name, params });
    return answers.shift() ?? ({ kind: 'network' } as RpcOutcome);
  });
  const sync = createSync({
    store,
    rpc,
    profileId: () => opts.profile ?? MARCO,
    now: () => now,
    inPunchWindow: () => opts.inWindow ?? true,
  });
  return { store, calls, rpc, sync, tick: (ms: number) => (now += ms) };
}

describe('T-17 outbox: scrittura e ordine', () => {
  test('TC-325 [T-17] ogni azione si scrive in outbox prima di inviarla, anche online (regola 1)', async () => {
    const h = harness([{ kind: 'network' }]);
    await h.sync.enqueue(row('a', MARCO, 'punch_in', T0));
    expect(await h.store.count(MARCO)).toBe(1);
    expect(h.calls).toHaveLength(1);
  });

  test('TC-325 [T-17] invio in ordine created_at, una alla volta, solo le righe di Marco (regola 4)', async () => {
    const h = harness([], { profile: MARCO });
    await h.store.put({ ...row('c', MARCO, 'end_break', T0 + 3000), attempts: 0, last_error: null });
    await h.store.put({ ...row('a', MARCO, 'punch_in', T0 + 1000), attempts: 0, last_error: null });
    await h.store.put({ ...row('l', LUCA, 'punch_in', T0 + 1500), attempts: 0, last_error: null });
    await h.store.put({ ...row('b', MARCO, 'start_break', T0 + 2000), attempts: 0, last_error: null });
    let inFlight = 0;
    let maxInFlight = 0;
    h.rpc.mockImplementation(async (name, params) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      h.calls.push({ name, params });
      await Promise.resolve();
      inFlight--;
      return { kind: 'ok', data: {} };
    });
    await h.sync.syncOnce();
    expect(h.calls.map((c) => c.params.p_client_op_id)).toEqual(['a', 'b', 'c']);
    expect(maxInFlight).toBe(1);
    expect(await h.store.count(LUCA)).toBe(1);
  });

  test('TC-325 [T-17] ogni invio ha p_device_now e p_shift_id', async () => {
    const h = harness([{ kind: 'ok', data: {} }]);
    await h.store.put({ ...row('a', MARCO, 'start_break', T0), attempts: 0, last_error: null });
    h.tick(90_000);
    await h.sync.syncOnce();
    expect(h.calls[0]!.params.p_shift_id).toBe(S3);
    expect(h.calls[0]!.params.p_device_now).toBe(new Date(T0 + 90_000).toISOString());
    expect(h.calls[0]!.params.p_device_at).toBe(new Date(T0).toISOString());
  });
});

describe('T-17 esiti della sincronizzazione', () => {
  test('TC-326 [T-17] ok → riga cancellata', async () => {
    const h = harness([{ kind: 'ok', data: {} }]);
    await h.store.put({ ...row('a', MARCO, 'punch_in', T0), attempts: 0, last_error: null });
    expect(await h.sync.syncOnce()).toBeNull();
    expect(await h.store.count(MARCO)).toBe(0);
  });

  test('TC-326 [T-17] backoff 5 s, 15 s, 60 s, poi ogni 60 s', () => {
    expect([1, 2, 3, 4, 10].map(retryDelayMs)).toEqual([5000, 15000, 60000, 60000, 60000]);
  });

  for (const [label, answer] of [
    ['rete', { kind: 'network' }],
    ['5xx', { kind: 'server', status: 503 }],
    ['NOT_AUTHENTICATED', { kind: 'business', code: 'NOT_AUTHENTICATED' }],
  ] as [string, RpcOutcome][]) {
    test(`TC-326 [T-17] ${label} → la riga resta, attempts++, ritenta dopo 5 s`, async () => {
      const h = harness([answer]);
      await h.store.put({ ...row('a', MARCO, 'punch_in', T0), attempts: 0, last_error: null });
      expect(await h.sync.syncOnce()).toBe(5000);
      const [r] = await h.store.list(MARCO);
      expect(r!.attempts).toBe(1);
      expect(await h.store.listFailed()).toHaveLength(0);
    });
  }

  test('TC-326 [T-17] SERVICE_NOT_OPEN dentro la finestra R-20 → ritenta (R-21)', async () => {
    const h = harness([{ kind: 'business', code: 'SERVICE_NOT_OPEN' }], { inWindow: true });
    await h.store.put({ ...row('a', MARCO, 'punch_in', T0), attempts: 0, last_error: null });
    expect(await h.sync.syncOnce()).toBe(5000);
    expect(await h.store.count(MARCO)).toBe(1);
  });

  test('TC-326 [T-17] SERVICE_NOT_OPEN fuori finestra → errore definitivo in failed_ops', async () => {
    const h = harness([{ kind: 'business', code: 'SERVICE_NOT_OPEN' }], { inWindow: false });
    await h.store.put({ ...row('a', MARCO, 'punch_in', T0), attempts: 0, last_error: null });
    await h.sync.syncOnce();
    expect(await h.store.count(MARCO)).toBe(0);
    expect((await h.store.listFailed()).map((f) => f.error_code)).toEqual(['SERVICE_NOT_OPEN']);
  });

  for (const [label, answer, code] of [
    ['ok: false', { kind: 'rejected', error: 'MONTH_CLOSED' }, 'MONTH_CLOSED'],
    ['P0001', { kind: 'business', code: 'ALREADY_CLOCKED_IN' }, 'ALREADY_CLOCKED_IN'],
  ] as [string, RpcOutcome, string][]) {
    test(`TC-326 [T-17] rifiuto ${label} → la riga e le successive dello stesso turno in failed_ops (regola 5)`, async () => {
      const h = harness([answer, { kind: 'ok', data: {} }]);
      await h.store.put({ ...row('a', MARCO, 'punch_in', T0), attempts: 0, last_error: null });
      await h.store.put({ ...row('b', MARCO, 'start_break', T0 + 1000), attempts: 0, last_error: null });
      await h.store.put({ ...row('x', MARCO, 'send_sos', T0 + 1500, null), attempts: 0, last_error: null });
      await h.sync.syncOnce();
      const failed = await h.store.listFailed();
      expect(failed.map((f) => f.client_op_id).sort()).toEqual(['a', 'b']);
      expect(failed.every((f) => f.error_code === code)).toBe(true);
      expect(h.calls.map((c) => c.params.p_client_op_id)).toEqual(['a', 'x']);
      expect(await h.store.count(MARCO)).toBe(0);
    });
  }

  test('TC-326 [T-17] p_offline falso al primo tentativo, vero dal secondo (D-28)', async () => {
    const h = harness([{ kind: 'network' }, { kind: 'ok', data: {} }]);
    await h.sync.enqueue(row('a', MARCO, 'punch_in', T0));
    h.tick(5000);
    await h.sync.syncOnce();
    expect(h.calls.map((c) => c.params.p_offline)).toEqual([false, true]);
  });
});

describe('T-17 logout', () => {
  test('TC-328 [T-17] Esci comunque: unregister_push_token prima, poi coda, cache e foto cancellate (regole 7, 8; M-01)', async () => {
    const store = createMemoryStore();
    await store.put({ ...row('a', MARCO, 'punch_in', T0), attempts: 0, last_error: null });
    await store.put({ ...row('l', LUCA, 'punch_in', T0), attempts: 0, last_error: null });
    const order: string[] = [];
    await logout({
      store: {
        ...store,
        clearAll: async () => {
          order.push('store');
          await store.clearAll();
        },
      },
      clearCache: async () => void order.push('cache'),
      deletePhotos: async () => void order.push('photos'),
      unregisterPushToken: async () => void order.push('unregister'),
      signOut: async () => void order.push('signOut'),
    });
    expect(order[0]).toBe('unregister');
    expect(order.at(-1)).toBe('signOut');
    expect(order).toEqual(expect.arrayContaining(['store', 'cache', 'photos']));
    expect(await store.count(MARCO)).toBe(0);
    expect(await store.count(LUCA)).toBe(0);
  });
});
