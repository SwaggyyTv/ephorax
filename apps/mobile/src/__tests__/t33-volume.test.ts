// TC-444 [T-33] D-69 tasti del volume: 4 pressioni entro 3 s mandano l'SOS (D-74).
import { describe, expect, test } from 'vitest';
import { COOLDOWN_MS, pressCounter, WINDOW_MS } from '../sos/volumeCount';

const run = (times: number[]) => {
  const c = pressCounter();
  return times.map((t) => c(t));
};

describe('T-33 SOS dai tasti del volume (D-69, D-74)', () => {
  test('TC-444 [T-33] 4 pressioni entro 3 s: SOS alla quarta', () => {
    expect(run([0, 300, 600, 900])).toEqual([false, false, false, true]);
  });

  test('TC-444 [T-33] 3 pressioni: niente; pressioni troppo distanziate: niente', () => {
    expect(run([0, 300, 600])).toEqual([false, false, false]);
    expect(run([0, 1000, 2000, WINDOW_MS + 500])).toEqual([false, false, false, false]);
  });

  test('TC-444 [T-33] la finestra scorre: contano le ultime 4 entro 3 s', () => {
    expect(run([0, 2500, 2800, 3100, 3400])).toEqual([false, false, false, false, true]);
  });

  test('TC-444 [T-33] dopo un invio 10 s di pausa, poi si può rimandare', () => {
    const c = pressCounter();
    [0, 100, 200].forEach((t) => c(t));
    expect(c(300)).toBe(true);
    expect([400, 500, 600, 700].map((t) => c(t))).toEqual([false, false, false, false]);
    const after = 300 + COOLDOWN_MS;
    expect([after, after + 100, after + 200, after + 300].map((t) => c(t))).toEqual([false, false, false, true]);
  });
});
