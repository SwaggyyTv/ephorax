// T-14: corsie per eventi sovrapposti nella vista Settimana (docs/13 TC-306; 09 A-02; algoritmo layoutDay del mockup).
import { describe, expect, test } from 'vitest';
import { layoutDay } from '../calendar/layout';

const h = (hh: number, mm = 0) => hh * 60 + mm;

describe('T-14 layoutDay', () => {
  test('TC-306 [T-14] due eventi sovrapposti in due corsie, il terzo a larghezza piena', () => {
    const out = layoutDay([
      { id: 's5', a: h(18), b: h(24) },
      { id: 's4', a: h(7, 30), b: h(19, 30) },
      { id: 'y', a: h(0), b: h(5) },
    ]);
    const by = Object.fromEntries(out.map((s) => [s.id, s]));
    expect(by.s4).toMatchObject({ lane: 0, n: 2 });
    expect(by.s5).toMatchObject({ lane: 1, n: 2 });
    expect(by.y).toMatchObject({ lane: 0, n: 1 });
  });

  test('TC-306 [T-14] un evento che inizia quando l\'altro finisce non si sovrappone', () => {
    const out = layoutDay([
      { id: 'a', a: h(8), b: h(12) },
      { id: 'b', a: h(12), b: h(16) },
    ]);
    expect(out.every((s) => s.n === 1 && s.lane === 0)).toBe(true);
  });

  test('TC-306 [T-14] corsia liberata riusata nello stesso gruppo', () => {
    const out = layoutDay([
      { id: 'lungo', a: h(6), b: h(20) },
      { id: 'm', a: h(7), b: h(9) },
      { id: 'p', a: h(10), b: h(12) },
    ]);
    const by = Object.fromEntries(out.map((s) => [s.id, s]));
    expect(by.lungo).toMatchObject({ lane: 0, n: 2 });
    expect(by.m).toMatchObject({ lane: 1, n: 2 });
    expect(by.p).toMatchObject({ lane: 1, n: 2 });
  });
});
