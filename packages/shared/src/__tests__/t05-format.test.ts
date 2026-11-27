// T-05: date e ore in Europe/Rome (02 Convenzioni, R-01).
import { describe, expect, test } from 'vitest';
import { formatDay, formatTime, shiftDay } from '../index';
import { rome } from './fixtures/seed';

describe('T-05 formattazione date', () => {
  test('TC-250 [T-05] giorno e ora locali da un istante UTC (R-01)', () => {
    expect(formatDay(rome(4, 18))).toBe('ven 27 nov');
    expect(formatTime(rome(4, 18))).toBe('18:00');
    // s5: ven 27 18:00 → sab 28 02:00 appartiene a venerdì
    expect(shiftDay(rome(4, 18))).toBe('2026-11-27');
  });

  test('TC-250 [T-05] cambio d’ora del 25/10/2026', () => {
    // 24/10 è CEST (UTC+2), 26/10 è CET (UTC+1)
    expect(formatTime(new Date(Date.UTC(2026, 9, 24, 5, 30)))).toBe('07:30');
    expect(formatTime(new Date(Date.UTC(2026, 9, 26, 6, 30)))).toBe('07:30');
    // 23:30 locali del 24/10 (CEST) = 21:30 UTC: il giorno resta il 24
    expect(shiftDay(new Date(Date.UTC(2026, 9, 24, 21, 30)))).toBe('2026-10-24');
  });
});
