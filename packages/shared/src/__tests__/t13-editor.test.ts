// T-13: cane personale preselezionato nell'editor del turno (docs/13 TC-303; R-12).
import { describe, expect, test } from 'vitest';
import { defaultDogFor } from '../index';

const marco = { id: 'mp', personalDogId: 'max' };
const luca = { id: 'lt', personalDogId: null };

describe('T-13 defaultDogFor', () => {
  test('TC-303 [T-13] turno K9, si aggiunge Marco → Max selezionato (R-12)', () => {
    expect(defaultDogFor(marco, { requiresK9: true })).toBe('max');
  });
  test('TC-303 [T-13] senza requires_k9 nessun cane', () => {
    expect(defaultDogFor(marco, { requiresK9: false })).toBeNull();
  });
  test('TC-303 [T-13] operatore senza cane personale → nessun cane', () => {
    expect(defaultDogFor(luca, { requiresK9: true })).toBeNull();
  });
});
