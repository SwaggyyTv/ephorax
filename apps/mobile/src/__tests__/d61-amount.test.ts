// D-61 punto 6 (deciso da Andrea il 04/12/2026): importo della Nuova spesa in euro, non in centesimi (M-14, R-71)
import { describe, expect, it } from 'vitest';
import { amountText, centsFromEuro } from '../spese/amount';

describe('D-61 importo in euro', () => {
  it('"12,50" e "12"', () => {
    expect(centsFromEuro('12,50')).toBe(1250);
    expect(centsFromEuro('12')).toBe(1200);
    expect(centsFromEuro('0,5')).toBe(50);
    expect(centsFromEuro('12.5')).toBe(1250);
    expect(centsFromEuro('')).toBe(0);
  });
  it('mentre si scrive: niente terzo decimale, niente lettere, massimo 5.000 € (R-71)', () => {
    expect(amountText('12,5', '12,50')).toBe('12,50');
    expect(amountText('12,50', '12,505')).toBe('12,50');
    expect(amountText('12', '12.')).toBe('12,');
    expect(amountText('', 'a')).toBe('');
    expect(amountText('500', '5001')).toBe('500');
    expect(amountText('500', '5000')).toBe('5000');
  });
});
