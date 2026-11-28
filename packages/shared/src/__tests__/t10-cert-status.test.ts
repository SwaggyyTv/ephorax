// T-10: stato del chip di una certificazione (docs/13 TC-288; 09 A-05; 08 M-20; R-82 soglia 30 giorni).
import { describe, expect, test } from 'vitest';
import { certStatus } from '../index';

const TODAY = '2026-11-26';

describe('T-10 certStatus', () => {
  test('TC-288 [T-10] nessuna scadenza → none', () => {
    expect(certStatus(null, TODAY)).toBe('none');
  });
  test('TC-288 [T-10] +60 giorni → valid', () => {
    expect(certStatus('2027-01-25', TODAY)).toBe('valid');
  });
  test('TC-288 [T-10] +30 giorni → expiring (≤ 30 g)', () => {
    expect(certStatus('2026-12-26', TODAY)).toBe('expiring');
  });
  test('TC-288 [T-10] +31 giorni → valid', () => {
    expect(certStatus('2026-12-27', TODAY)).toBe('valid');
  });
  test('TC-288 [T-10] +4 giorni → expiring', () => {
    expect(certStatus('2026-11-30', TODAY)).toBe('expiring');
  });
  test('TC-288 [T-10] oggi → expiring (scade oggi, vale ancora)', () => {
    expect(certStatus('2026-11-26', TODAY)).toBe('expiring');
  });
  test('TC-288 [T-10] −1 giorno → expired', () => {
    expect(certStatus('2026-11-25', TODAY)).toBe('expired');
  });
});
