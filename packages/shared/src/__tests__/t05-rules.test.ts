// T-05: regole pure (docs/13 TC-01…TC-10; R-02, R-03, R-04, R-11, R-22).
import { describe, expect, test } from 'vitest';
import {
  breakMinutes,
  conflicts,
  countConflicts,
  formatDuration,
  formatMoney,
  formatTimer,
  haversine,
  inZone,
  inZoneByDistance,
  workMinutes,
} from '../index';
import { rome, seedContext } from './fixtures/seed';

const one = (profileId: string, dogId: string | null = null) => [{ profileId, dogId }];

describe('T-05 regole', () => {
  test('TC-01 [T-05] workMinutes 07:28–19:41 con pausa 13:00–13:30 → 703 (R-02)', () => {
    const m = workMinutes(
      { clockInAt: rome(1, 7, 28), clockOutAt: rome(1, 19, 41) },
      [{ startedAt: rome(1, 13, 0), endedAt: rome(1, 13, 30) }],
      rome(3, 7, 40),
    );
    expect(m).toBe(703);
  });

  test('TC-02 [T-05] workMinutes con pausa aperta e now 13:10 conta fino a 13:00 (R-02)', () => {
    const m = workMinutes(
      { clockInAt: rome(3, 7, 28), clockOutAt: null },
      [{ startedAt: rome(3, 13, 0), endedAt: null }],
      rome(3, 13, 10),
    );
    expect(m).toBe(13 * 60 - (7 * 60 + 28));
  });

  test('TC-03 [T-05] inZone distanza 160, raggio 150, accuratezza 20 → in zona (R-22)', () => {
    expect(inZoneByDistance(160, 150, 20)).toBe(true);
  });

  test('TC-04 [T-05] inZone distanza 220, raggio 150, accuratezza 200 → fuori zona, tolleranza max 50 (R-22)', () => {
    expect(inZoneByDistance(220, 150, 200)).toBe(false);
    expect(inZoneByDistance(200, 150, 200)).toBe(true);
  });

  test('TC-05 [T-05] conflicts: Luca su VIP-B lun 05:30–19:00, nuovo lun 14:00–22:00 → overlap (R-11)', () => {
    const out = conflicts(
      { projectId: 'A', startsAt: rome(0, 14), endsAt: rome(0, 22), requiresK9: false, assignments: one('lt') },
      seedContext(),
    );
    const o = out.filter((x) => x.code === 'overlap');
    expect(o).toHaveLength(1);
    expect(o[0]).toMatchObject({ level: 'warning', profileId: 'lt', text: 'Già assegnato su VIP-B, Lun 23 05:30-19:00' });
  });

  test('TC-06 [T-05] conflicts: fine 19:30, nuovo inizio il giorno dopo alle 05:00 → rest (R-11)', () => {
    const out = conflicts(
      { projectId: 'A', startsAt: rome(5, 5), endsAt: rome(5, 12), requiresK9: false, assignments: one('lt') },
      seedContext(),
    );
    const r = out.filter((x) => x.code === 'rest');
    expect(r).toHaveLength(1);
    expect(r[0]!.text).toBe('Meno di 11 ore di riposo rispetto a VIP-A (Ven 27 07:30)');
    expect(out.some((x) => x.code === 'overlap')).toBe(false);
  });

  test("TC-07 [T-05] conflicts: porto d'armi di Luca scade tra 4 giorni, escort domani → cert_expiring, non contato (R-11)", () => {
    const ctx = seedContext();
    ctx.shifts = [];
    const out = conflicts(
      { projectId: 'A', startsAt: rome(4, 7, 30), endsAt: rome(4, 19, 30), requiresK9: false, assignments: one('lt') },
      ctx,
    );
    expect(out.find((x) => x.code === 'cert_expiring')).toMatchObject({
      level: 'info',
      profileId: 'lt',
      text: "Porto d'armi scade il Ven 27/11",
    });
    expect(countConflicts(out)).toBe(0);
  });

  test('TC-08 [T-05] conflicts: Max assegnato a Davide → dog_owned_by_other (R-11)', () => {
    const ctx = seedContext();
    ctx.shifts = [];
    const out = conflicts(
      { projectId: 'K', startsAt: rome(8, 9), endsAt: rome(8, 13), requiresK9: true, assignments: one('dr', 'max') },
      ctx,
    );
    expect(out.find((x) => x.code === 'dog_owned_by_other')).toMatchObject({
      level: 'warning',
      profileId: 'dr',
      text: 'Max è il cane personale di Marco Polo',
    });
  });

  test('TC-09 [T-05] conflicts: turno K9 senza cani → k9_without_dog sul turno (R-11)', () => {
    const ctx = seedContext();
    ctx.shifts = [];
    const out = conflicts(
      { projectId: 'K', startsAt: rome(8, 9), endsAt: rome(8, 13), requiresK9: true, assignments: one('dr') },
      ctx,
    );
    expect(out.find((x) => x.code === 'k9_without_dog')).toMatchObject({
      level: 'warning',
      profileId: null,
      text: 'Turno K9 senza nessun cane assegnato',
    });
  });

  test('TC-10 [T-05] formattazione: 703 → "11 h 43" e "11:43"; 3850 → "38,50 €" (R-04)', () => {
    expect(formatDuration(703)).toBe('11 h 43');
    expect(formatTimer(703)).toBe('11:43');
    expect(formatMoney(3850)).toBe('38,50 €');
    expect(formatDuration(258)).toBe('4 h 18');
    expect(formatMoney(3800)).toBe('38,00 €');
  });

  test('TC-241 [T-05] breakMinutes con una pausa chiusa e una aperta (R-03)', () => {
    const b = [
      { startedAt: rome(3, 13), endedAt: rome(3, 13, 30) },
      { startedAt: rome(3, 15), endedAt: null },
    ];
    expect(breakMinutes(b, rome(3, 15, 10))).toBe(40);
  });

  test('TC-242 [T-05] haversine in metri interi (R-22)', () => {
    const d = haversine({ lat: 45.4642, lng: 9.19 }, { lat: 45.4705, lng: 9.1793 });
    expect(Number.isInteger(d)).toBe(true);
    expect(d).toBeGreaterThan(1050);
    expect(d).toBeLessThan(1090);
    expect(haversine({ lat: 45.4642, lng: 9.19 }, { lat: 45.4642, lng: 9.19 })).toBe(0);
  });

  test('TC-243 [T-05] posizione assente o simulata = fuori zona (R-22, 12)', () => {
    const place = { lat: 45.4642, lng: 9.19 };
    expect(inZone(null, place, 150)).toEqual({ inZone: false, distance: null });
    expect(inZone({ ...place, accuracy: 5, mocked: true }, place, 150).inZone).toBe(false);
    expect(inZone({ ...place, accuracy: 5 }, place, 150)).toEqual({ inZone: true, distance: 0 });
  });
});
