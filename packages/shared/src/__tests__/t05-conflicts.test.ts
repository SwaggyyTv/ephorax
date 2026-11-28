// T-05: avvisi di R-11 non coperti da TC-05…TC-09.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { conflicts, countConflicts, type ShiftDraft } from '../index';
import { isoDay, rome, seedContext } from './fixtures/seed';

const draft = (over: Partial<ShiftDraft>): ShiftDraft => ({
  projectId: 'A',
  startsAt: rome(8, 9),
  endsAt: rome(8, 17),
  requiresK9: false,
  assignments: [],
  ...over,
});

describe('T-05 avvisi R-11', () => {
  test('TC-244 [T-05] leave: ferie approvate di Davide il 25/11 (R-11)', () => {
    const ctx = seedContext();
    ctx.shifts = [];
    const out = conflicts(
      draft({ projectId: 'K', startsAt: rome(2, 9), endsAt: rome(2, 13), assignments: [{ profileId: 'dr', dogId: null }] }),
      ctx,
    );
    expect(out.find((x) => x.code === 'leave')).toMatchObject({ level: 'warning', profileId: 'dr', text: 'Ferie approvate Mer 25/11' });
  });

  test('TC-244 [T-05] leave: ferie in attesa non generano avviso (R-11)', () => {
    const ctx = seedContext();
    ctx.shifts = [];
    const out = conflicts(
      draft({ projectId: 'K', startsAt: rome(10, 9), endsAt: rome(10, 13), assignments: [{ profileId: 'lt', dogId: null }] }),
      ctx,
    );
    expect(out.some((x) => x.code === 'leave')).toBe(false);
  });

  test("TC-245 [T-05] cert_missing: escort senza porto d'armi (R-11)", () => {
    const ctx = seedContext();
    ctx.shifts = [];
    ctx.profiles.lt!.certs = ctx.profiles.lt!.certs.filter((c) => c.code !== 'porto_armi');
    const out = conflicts(draft({ assignments: [{ profileId: 'lt', dogId: null }] }), ctx);
    expect(out.find((x) => x.code === 'cert_missing')).toMatchObject({ level: 'warning', text: "Manca: Porto d'armi" });
  });

  test('TC-246 [T-05] cert_expired: turno dopo la scadenza, contato (R-11)', () => {
    const ctx = seedContext();
    ctx.shifts = [];
    const out = conflicts(draft({ assignments: [{ profileId: 'lt', dogId: null }] }), ctx);
    const e = out.find((x) => x.code === 'cert_expired');
    expect(e).toMatchObject({ level: 'warning', text: "Porto d'armi scaduto il Ven 27/11" });
    expect(countConflicts(out)).toBeGreaterThanOrEqual(1);
  });

  test('TC-247 [T-05] not_k9, dog_unavailable, dog_overlap (R-11)', () => {
    const ctx = seedContext();
    ctx.dogs.zeus!.status = 'injured';
    const out = conflicts(
      draft({ projectId: 'E', startsAt: rome(4, 20), endsAt: rome(4, 23), requiresK9: true, assignments: [{ profileId: 'lt', dogId: 'zeus' }] }),
      ctx,
    );
    expect(out.find((x) => x.code === 'not_k9')?.text).toBe('Non ha la certificazione K9');
    expect(out.find((x) => x.code === 'dog_unavailable')?.text).toBe('Zeus risulta: infortunato');
    expect(out.find((x) => x.code === 'dog_overlap')?.text).toBe('Zeus è già su Evento Milano, Ven 27 18:00');
  });

  test('TC-248 [T-05] turni rimossi e turno stesso esclusi; le info non contano (R-11)', () => {
    const ctx = seedContext();
    const s4 = ctx.shifts.find((s) => s.id === 's4')!;
    // modifica di s4: non è in conflitto con sé stesso
    const self = conflicts({ ...s4, id: 's4' }, ctx).filter((x) => x.code === 'overlap' || x.code === 'dog_overlap');
    expect(self).toHaveLength(0);
    // s4 rimosso: un turno nuovo sovrapposto non lo vede
    s4.deletedAt = rome(3, 7);
    const out = conflicts(draft({ startsAt: rome(4, 8), endsAt: rome(4, 12), assignments: [{ profileId: 'gb', dogId: null }] }), ctx);
    expect(out.some((x) => x.code === 'overlap')).toBe(false);
    const list = [
      { code: 'cert_expiring', level: 'info', profileId: 'lt', text: '' },
      { code: 'overlap', level: 'warning', profileId: 'lt', text: '' },
    ] as const;
    expect(countConflicts([...list])).toBe(1);
  });

  test('TC-249 [T-05] testi degli avvisi da it.json con i segnaposto sostituiti (R-11)', () => {
    const it = JSON.parse(readFileSync(resolve(__dirname, '../../i18n/it.json'), 'utf8')) as Record<string, unknown>;
    const c = (it as { conflicts?: Record<string, string> }).conflicts;
    expect(c).toBeDefined();
    expect(c).toMatchObject({
      overlap: 'Già assegnato su {{project}}, {{day}} {{start}}-{{end}}',
      rest: 'Meno di 11 ore di riposo rispetto a {{project}} ({{day}} {{start}})',
      leave: 'Ferie approvate {{from}} - {{to}}',
      cert_missing: 'Manca: {{cert}}',
      cert_expired: '{{cert}} scaduto il {{date}}',
      cert_expiring: '{{cert}} scade il {{date}}',
      not_k9: 'Non ha la certificazione K9',
      dog_unavailable: '{{dog}} risulta: {{status}}',
      dog_owned_by_other: '{{dog}} è il cane personale di {{owner}}',
      dog_overlap: '{{dog}} è già su {{project}}, {{day}} {{start}}',
      k9_without_dog: 'Turno K9 senza nessun cane assegnato',
    });
    expect(isoDay(0)).toBe('2026-11-23');
  });
});
