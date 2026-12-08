// TC-331 [T-17] l'app si apre senza rete: il turno corrente usa l'ultima copia sul telefono (12; CI 08/12/2026: senza
// copia né pausa lo Shell restava vuoto).
import { describe, expect, test } from 'vitest';
import { withOfflineCopy, type CopyStore } from '../offline/copy';

const mem = (): CopyStore & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, get: async (k) => m.get(k) ?? null, set: async (k, v) => void m.set(k, v) };
};
const offline = () => Promise.reject(new TypeError('Network request failed'));

describe('TC-331 [T-17] copia offline del turno corrente', () => {
  test('con la rete legge e salva la copia', async () => {
    const s = mem();
    expect(await withOfflineCopy('current:a', async () => ({ hasOpenEntry: true }), s)).toEqual({ hasOpenEntry: true });
    await Promise.resolve();
    expect(JSON.parse(s.m.get('current:a')!)).toEqual({ hasOpenEntry: true });
  });
  test('senza rete vale l ultima copia', async () => {
    const s = mem();
    s.m.set('current:a', JSON.stringify({ hasOpenEntry: true, currentShiftId: 's1' }));
    expect(await withOfflineCopy('current:a', offline, s)).toEqual({ hasOpenEntry: true, currentShiftId: 's1' });
  });
  test('senza rete e senza copia la richiesta fallisce (lo Shell si apre lo stesso: isError)', async () => {
    await expect(withOfflineCopy('current:a', offline, mem())).rejects.toThrow('Network request failed');
  });
});

test('TC-331 [T-17] useCurrent non va in pausa senza rete e usa la copia', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../current.ts', import.meta.url), 'utf8');
  expect(src).toMatch(/networkMode: 'always'/);
  expect(src).toMatch(/queryFn: \(\) => loadCurrentCached\(profileId!\)/);
});

test('TC-331 [T-17] un inizio turno in coda vale come timbratura aperta (si apre Timbra anche senza rete)', async () => {
  const { hasQueuedPunchIn } = await import('../offline/optimistic');
  expect(hasQueuedPunchIn([{ rpc: 'punch_in' }, { rpc: 'start_break' }])).toBe(true);
  expect(hasQueuedPunchIn([{ rpc: 'start_break' }])).toBe(false);
  expect(hasQueuedPunchIn([])).toBe(false);
});

test('TC-331 [T-17] I miei turni senza rete: ultima copia sul telefono', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../../app/turni/index.tsx', import.meta.url), 'utf8');
  expect(src).toMatch(/withOfflineCopy\(`upcoming:\$\{me\}`/);
  expect(src).toMatch(/networkMode: 'always'/);
});
