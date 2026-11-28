// T-30: totali della nota spese e compressione della foto (docs/13 TC-387; R-76; 02 Foto scontrino).
import { describe, expect, test } from 'vitest';
import { compressReceipt, totals } from '../index';

describe('T-30 totals', () => {
  test('TC-387 [T-30] da rimborsare = approvate senza anticipo VIP; da fatturare = approvate con anticipo VIP (R-76)', () => {
    const t = totals([
      { amountCents: 4550, status: 'approved', vipAdvance: false },
      { amountCents: 1200, status: 'approved', vipAdvance: false },
      { amountCents: 8000, status: 'approved', vipAdvance: true },
      { amountCents: 999, status: 'rejected', vipAdvance: false },
      { amountCents: 3000, status: 'rejected', vipAdvance: true },
    ]);
    expect(t).toEqual({ reimburseCents: 5750, invoiceCents: 8000 });
  });
  test('TC-387 [T-30] nessuna riga approvata → zero', () => {
    expect(totals([{ amountCents: 500, status: 'rejected', vipAdvance: false }])).toEqual({ reimburseCents: 0, invoiceCents: 0 });
  });
  test('TC-387 [T-30] centesimi interi, nessun arrotondamento', () => {
    const t = totals([
      { amountCents: 1, status: 'approved', vipAdvance: false },
      { amountCents: 2, status: 'approved', vipAdvance: false },
    ]);
    expect(t.reimburseCents).toBe(3);
    expect(Number.isInteger(t.reimburseCents)).toBe(true);
  });
});

describe('T-30 compressReceipt', () => {
  test('TC-387 [T-30] foto 4000×3000 → JPEG 1600×1200, qualità 0.7', () => {
    expect(compressReceipt({ width: 4000, height: 3000 })).toEqual({ width: 1600, height: 1200, quality: 0.7, format: 'jpeg' });
  });
  test('TC-387 [T-30] verticale 3000×4000 → lato lungo 1600', () => {
    expect(compressReceipt({ width: 3000, height: 4000 })).toEqual({ width: 1200, height: 1600, quality: 0.7, format: 'jpeg' });
  });
  test('TC-387 [T-30] foto più piccola di 1600 non si ingrandisce', () => {
    expect(compressReceipt({ width: 1200, height: 900 })).toEqual({ width: 1200, height: 900, quality: 0.7, format: 'jpeg' });
  });
});
