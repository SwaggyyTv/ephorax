// TC-296 [T-13] fn_conflicts SQL = conflicts() TS su 10 casi (05 R-11; 14 T-13).
// Le stesse 10 bozze vanno a check_conflicts (server, seed locale) e a conflicts() con seedContext() (copia del seed):
// stessi codici, livelli, persone e testi. Serve lo stack Supabase locale: gira in CI.
import { execSync } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, test } from 'vitest';
import { conflicts, type ShiftDraft } from '../../packages/shared/src/index';
import { rome, seedContext } from '../../packages/shared/src/__tests__/fixtures/seed';

const ROOT = resolve(__dirname, '../..');
let api = '';
let anonKey = '';
let serviceKey = '';
let jwtSecret = '';
const id: Record<string, string> = {}; // chiave della fixture → uuid del seed

const NAMES: Record<string, string> = { mp: 'Marco Polo', gb: 'Giulia Bianchi', lt: 'Luca Testa', sm: 'Sara Marini', dr: 'Davide Ricci', mx: 'Massimiliano' };
const DOGS = ['max', 'zeus', 'ila', 'bruno', 'tess'];
const PROJECTS: Record<string, string> = { A: 'VIP-A', B: 'VIP-B', E: 'Evento Milano', S: 'Sorveglianza sede', K: 'Training K9' };

async function rest<T>(path: string): Promise<T> {
  const r = await fetch(`${api}/rest/v1/${path}`, { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } });
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
  return (await r.json()) as T;
}

function jwt(sub: string): string {
  const b = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const body = `${b({ alg: 'HS256', typ: 'JWT' })}.${b({ sub, role: 'authenticated', aud: 'authenticated', aal: 'aal2', iat: now, exp: now + 600, session_id: randomUUID() })}`;
  return `${body}.${createHmac('sha256', jwtSecret).update(body).digest('base64url')}`;
}

// 10 bozze: [descrizione, bozza con le chiavi della fixture]
const d = (projectId: string, day: number, s: [number, number], e: [number, number], k9: boolean, a: [string, string | null][], shiftId?: string): ShiftDraft => {
  const startsAt = rome(day, s[0], s[1]);
  let endsAt = rome(day, e[0], e[1]);
  if (endsAt <= startsAt) endsAt = rome(day + 1, e[0], e[1]);
  return { ...(shiftId ? { id: shiftId } : {}), projectId, startsAt, endsAt, requiresK9: k9, assignments: a.map(([profileId, dogId]) => ({ profileId, dogId })) };
};
const CASES: [string, ShiftDraft][] = [
  ['nessun avviso', d('B', 7, [8, 0], [12, 0], false, [['mx', null]])],
  ['sovrapposizione con s4', d('B', 4, [10, 0], [14, 0], false, [['lt', null]])],
  ['riposo sotto 11 ore dopo s3', d('B', 4, [4, 0], [6, 0], false, [['gb', null]])],
  ['ferie approvate di Davide', d('B', 2, [8, 0], [12, 0], false, [['dr', null]])],
  ['ferie in attesa di Luca', d('B', 10, [8, 0], [12, 0], false, [['lt', null]])],
  ['porto d\'armi scaduto il 27/11', d('A', 6, [8, 0], [12, 0], true, [['lt', null]])],
  ['porto d\'armi in scadenza (Giulia, 15/12)', d('A', 5, [8, 0], [12, 0], false, [['gb', null]])],
  ['non K9 con un cane', d('K', 7, [9, 0], [13, 0], true, [['sm', 'ila']])],
  ['cane personale di un altro', d('K', 7, [9, 0], [13, 0], true, [['dr', 'max']])],
  ['cane già su un altro turno e K9 senza cane', d('E', 4, [19, 0], [23, 0], true, [['mp', 'zeus'], ['dr', null]])],
];

const toServer = (x: ShiftDraft) => ({
  shift_id: x.id ? id[x.id] : null,
  project_id: id[x.projectId],
  starts_at: x.startsAt.toISOString(),
  ends_at: x.endsAt.toISOString(),
  requires_k9: x.requiresK9,
  is_open_ended: false,
  notes: null,
  assignments: x.assignments.map((a, i) => ({ profile_id: id[a.profileId], dog_id: a.dogId ? id[a.dogId] : null, is_team_leader: i === 0 })),
});
const back = (uuid: string | null) => (uuid == null ? null : (Object.entries(id).find(([, v]) => v === uuid)?.[0] ?? uuid));
const norm = (l: { code: string; level: string; profileId: string | null; text: string }[]) =>
  l.map((c) => `${c.code}|${c.level}|${c.profileId}|${c.text}`).sort();

beforeAll(async () => {
  const st = JSON.parse(execSync('pnpm exec supabase status -o json', { cwd: ROOT, encoding: 'utf8' })) as Record<string, string>;
  api = st.API_URL ?? '';
  anonKey = st.ANON_KEY ?? '';
  serviceKey = st.SERVICE_ROLE_KEY ?? '';
  jwtSecret = st.JWT_SECRET ?? '';
  for (const p of await rest<{ id: string; legal_name: string }[]>('profiles?select=id,legal_name'))
    for (const [k, n] of Object.entries(NAMES)) if (p.legal_name === n) id[k] = p.id;
  for (const g of await rest<{ id: string; name: string }[]>('dogs?select=id,name')) if (DOGS.includes(g.name.toLowerCase())) id[g.name.toLowerCase()] = g.id;
  for (const p of await rest<{ id: string; code_name: string }[]>('projects?select=id,code_name'))
    for (const [k, n] of Object.entries(PROJECTS)) if (p.code_name === n) id[k] = p.id;
}, 120_000);

describe('T-13 parità fn_conflicts / conflicts()', () => {
  test('TC-296 [T-13] 10 bozze nella fixture condivisa', () => {
    expect(CASES).toHaveLength(10);
  });

  for (const [label, draft] of CASES) {
    test(`TC-296 [T-13] ${label}: stessi codici, livelli, persone e testi`, async () => {
      const r = await fetch(`${api}/rest/v1/rpc/check_conflicts`, {
        method: 'POST',
        headers: { apikey: anonKey, Authorization: `Bearer ${jwt(id.mx!)}`, 'content-type': 'application/json' },
        body: JSON.stringify({ p_draft: toServer(draft) }),
      });
      expect(r.status, await r.clone().text()).toBe(200);
      const j = (await r.json()) as { data?: { warnings: { code: string; level: string; profile_id: string | null; text: string }[] } };
      const server = (j.data?.warnings ?? []).map((w) => ({ code: w.code, level: w.level, profileId: back(w.profile_id), text: w.text }));
      const client = conflicts(draft, seedContext());
      expect(norm(client)).toEqual(norm(server));
    });
  }
});
