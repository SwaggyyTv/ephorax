// TC-444 [T-33] D-69 tasti del volume: 4 pressioni entro 3 s mandano l'SOS (D-74).
import { describe, expect, test } from 'vitest';
import { CONFIRM_WINDOW_MS, COOLDOWN_MS, pressCounter, PRESSES_CONFIRM, WINDOW_MS } from '../sos/volumeCount';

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

describe('TC-444 [T-33] "Stai attivando SOS" aperta e i tasti continuano (D-74, Andrea 08/12)', () => {
  test('altre 4 pressioni entro 5 s mandano comunque, senza pausa', () => {
    const c = pressCounter(CONFIRM_WINDOW_MS, 0);
    expect([0, 1_500, 3_000].map((t) => c(t))).toEqual([false, false, false]);
    expect(c(4_500)).toBe(true);
  });
  test('pressioni sparse con la schermata aperta: niente', () => {
    const c = pressCounter(CONFIRM_WINDOW_MS, 0);
    expect([0, 2_000, 4_000, 6_000, 8_000].some((t) => c(t))).toBe(false);
  });
});

describe('TC-444 [T-33] schermo acceso', () => {
  test('con Ephorax davanti i tasti arrivano uno per uno: 4 pressioni entro 3 s aprono la conferma, 3 no', () => {
    const c = pressCounter(WINDOW_MS, COOLDOWN_MS);
    expect([0, 300, 600].map((t) => c(t))).toEqual([false, false, false]);
    expect(c(900)).toBe(true);
  });
  test('con la conferma aperta si leggono i cambi di volume: la prima pressione apre solo il pannello, ne bastano 3', () => {
    const c = pressCounter(CONFIRM_WINDOW_MS, 0, PRESSES_CONFIRM);
    expect([0, 500, 1_000].map((t) => c(t))).toEqual([false, false, true]);
  });
});
