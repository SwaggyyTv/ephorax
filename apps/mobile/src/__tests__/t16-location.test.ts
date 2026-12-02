// T-16: posizione alla pressione di Inizia turno (docs/13 TC-322; docs/12 Posizione).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test, vi } from 'vitest';
import { positionForPunch, type Fix } from '../location';

const NOW = Date.UTC(2026, 10, 26, 6, 40);
const fix = (agoMs: number): Fix => ({ lat: 45.4642, lng: 9.19, accuracy: 12, timestamp: NOW - agoMs });
const IT = join(__dirname, '../../../../packages/shared/i18n/it.json');
const flat = (o: Record<string, unknown>): string[] =>
  Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as Record<string, unknown>)));
const DENIED = 'Posizione non disponibile. La timbratura sarà segnalata al team leader.';

describe('T-16 positionForPunch', () => {
  test('TC-322 [T-16] ultima posizione di 10 s fa → riusata, niente nuova lettura', async () => {
    const getCurrent = vi.fn(async () => fix(0));
    const r = await positionForPunch({
      permission: async () => 'granted',
      last: () => fix(10_000),
      getCurrent,
      now: () => NOW,
    });
    expect(r.fix?.timestamp).toBe(NOW - 10_000);
    expect(getCurrent).not.toHaveBeenCalled();
  });

  test('TC-322 [T-16] ultima posizione di 20 s fa → getCurrentPositionAsync con timeout 8 s', async () => {
    const getCurrent = vi.fn(async () => fix(0));
    const r = await positionForPunch({
      permission: async () => 'granted',
      last: () => fix(20_000),
      getCurrent,
      now: () => NOW,
    });
    expect(getCurrent).toHaveBeenCalledWith({ accuracy: 'high', timeoutMs: 8000 });
    expect(r.fix?.timestamp).toBe(NOW);
  });

  test('TC-322 [T-16] permesso negato → null e testo "Posizione non disponibile…"', async () => {
    const getCurrent = vi.fn(async () => fix(0));
    const r = await positionForPunch({
      permission: async () => 'denied',
      last: () => null,
      getCurrent,
      now: () => NOW,
    });
    expect(r.fix).toBeNull();
    expect(r.message).toBe(DENIED);
    expect(getCurrent).not.toHaveBeenCalled();
  });

  test('TC-322 [T-16] il testo viene da it.json', () => {
    expect(flat(JSON.parse(readFileSync(IT, 'utf8')) as Record<string, unknown>)).toContain(DENIED);
  });

  test('TC-322 [T-16] timeout della lettura → null, la timbratura parte lo stesso (R-22)', async () => {
    const r = await positionForPunch({
      permission: async () => 'granted',
      last: () => null,
      getCurrent: async () => {
        throw new Error('timeout');
      },
      now: () => NOW,
    });
    expect(r.fix).toBeNull();
  });
});
