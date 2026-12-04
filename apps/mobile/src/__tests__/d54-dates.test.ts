// D-54 (deciso da Andrea il 04/12/2026): le date scritte a mano sono GG-MM-AA (M-19 Dal e Al)
import { describe, expect, it } from 'vitest';
import { isoFromInput } from '../dates';

describe('D-54 isoFromInput', () => {
  it('GG-MM-AA', () => expect(isoFromInput('24-12-26')).toBe('2026-12-24'));
  it('altri separatori, una cifra, anno a quattro cifre', () => {
    expect(isoFromInput('1/2/27')).toBe('2027-02-01');
    expect(isoFromInput('05.01.2027')).toBe('2027-01-05');
  });
  it('date inesistenti o altri formati → null', () => {
    expect(isoFromInput('31-02-26')).toBeNull();
    expect(isoFromInput('2026-12-24')).toBeNull();
    expect(isoFromInput('24-13-26')).toBeNull();
    expect(isoFromInput('')).toBeNull();
  });
});
