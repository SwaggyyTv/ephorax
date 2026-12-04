// Seed del mockup (function seed(), docs/04 Dati di esempio) in forma di ConflictContext per i test puri.
// Giorni contati da lunedì 23/11/2026; a novembre Europe/Rome = UTC+1.
import type { ConflictContext, ShiftLite } from '../../rules/conflicts';

export const rome = (d: number, h: number, m = 0) => new Date(Date.UTC(2026, 10, 23 + d, h - 1, m));
export const isoDay = (d: number) => new Date(Date.UTC(2026, 10, 23 + d)).toISOString().slice(0, 10);
export const NOW = rome(3, 7, 40); // gio 26 07:40

const sh = (
  id: string,
  projectId: string,
  d: number,
  s: [number, number],
  e: [number, number],
  k9: boolean,
  a: [string, string | null][],
): ShiftLite => {
  const startsAt = rome(d, s[0], s[1]);
  let endsAt = rome(d, e[0], e[1]);
  if (endsAt <= startsAt) endsAt = rome(d + 1, e[0], e[1]);
  return {
    id,
    projectId,
    startsAt,
    endsAt,
    requiresK9: k9,
    deletedAt: null,
    assignments: a.map(([profileId, dogId]) => ({ profileId, dogId })),
  };
};

export const SHIFTS: ShiftLite[] = [
  sh('s6', 'B', 0, [5, 30], [19, 0], false, [['gb', null], ['lt', null]]),
  sh('s9', 'K', 0, [9, 0], [13, 0], true, [['dr', 'zeus']]),
  sh('s1', 'A', 1, [7, 30], [19, 30], true, [['gb', null], ['mp', 'max']]),
  sh('s2', 'A', 2, [7, 30], [19, 30], true, [['gb', null], ['mp', 'max'], ['lt', null]]),
  sh('s3', 'A', 3, [7, 30], [19, 30], true, [['gb', null], ['mp', 'max'], ['dr', 'zeus'], ['lt', null]]),
  sh('s4', 'A', 4, [7, 30], [19, 30], true, [['gb', null], ['mp', 'max'], ['lt', null]]),
  sh('s5', 'E', 4, [18, 0], [2, 0], true, [['sm', null], ['dr', 'zeus']]),
  sh('s7', 'S', 5, [22, 0], [6, 0], false, [['mx', null], ['dr', null], ['sm', null]]),
];

const c = (code: string, exp: number | null) => ({ code, expiresOn: exp == null ? null : isoDay(exp) });

export function seedContext(): ConflictContext {
  return {
    shifts: structuredClone(SHIFTS),
    profiles: {
      // nomi mostrati (D-64.2): "Cognome N.", come profiles.full_name
      mp: { name: 'Polo M.', isK9: true, certs: [c('porto_armi', 400), c('patente', 900), c('k9', null)] },
      gb: { name: 'Bianchi G.', isK9: false, certs: [c('porto_armi', 22), c('patente', 700)] },
      lt: { name: 'Testa L.', isK9: false, certs: [c('porto_armi', 4), c('patente', 500)] },
      sm: { name: 'Marini S.', isK9: false, certs: [c('porto_armi', 300), c('guida', 120)] },
      dr: { name: 'Ricci D.', isK9: true, certs: [c('porto_armi', 200), c('patente', 600), c('k9', null)] },
      mx: { name: 'Massimiliano', isK9: false, certs: [c('porto_armi', 500), c('patente', 800)] },
    },
    dogs: {
      max: { name: 'Max', status: 'operational', ownerId: 'mp' },
      zeus: { name: 'Zeus', status: 'operational', ownerId: null },
      ila: { name: 'Ila', status: 'operational', ownerId: null },
      bruno: { name: 'Bruno', status: 'operational', ownerId: null },
      tess: { name: 'Tess', status: 'operational', ownerId: null },
    },
    leaves: [
      { profileId: 'dr', startDate: isoDay(2), endDate: isoDay(2), status: 'approved' },
      { profileId: 'lt', startDate: isoDay(10), endDate: isoDay(11), status: 'pending' },
      { profileId: 'sm', startDate: isoDay(21), endDate: isoDay(25), status: 'pending' },
    ],
    projects: {
      A: { name: 'VIP-A', typeCode: 'escort' },
      B: { name: 'VIP-B', typeCode: 'escort' },
      E: { name: 'Evento Milano', typeCode: 'evento' },
      S: { name: 'Sorveglianza sede', typeCode: 'sorv' },
      K: { name: 'Training K9', typeCode: 'training' },
    },
    requirements: { escort: ['porto_armi'], evento: ['porto_armi'], sorv: ['porto_armi'], training: [] },
    certLabels: { porto_armi: "Porto d'armi", patente: 'Patente', k9: 'Certificazione K9', guida: 'Guida difensiva' },
    settings: { restMinMinutes: 660, certWarnDays: 30 },
  };
}
