// T-05: uno schema zod per ogni RPC di 07, con le chiavi = parametri p_* (07, zod).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { rpcSchemas } from '../index';

const api = readFileSync(resolve(__dirname, '../../../../docs/07-api.md'), 'utf8');
const rpcPart = api.slice(0, api.indexOf('## Edge Functions'));
const sections = rpcPart.split(/^### /m).slice(1);
const rpcs: { name: string; params: Set<string> }[] = [];
for (const s of sections) {
  const head = s.split('\n')[0]!;
  const names = [...head.matchAll(/`([a-z_]+)`/g)].map((m) => m[1]!);
  // 07 scrive i parametri da soli (`p_shift_id`) o con il tipo (`p_time_entry_ids uuid[]`, `request_leave(p_start date, …)`)
  const params = new Set([...s.matchAll(/`([^`\n]+)`/g)].flatMap((m) => [...m[1]!.matchAll(/\b(p_[a-z_]+)/g)].map((x) => x[1]!)));
  for (const name of names) rpcs.push({ name, params });
}

// D-28: tutte le RPC della coda (07 regola 3b) hanno p_offline.
const QUEUE = ['punch_in', 'start_break', 'end_break', 'request_end', 'send_sos', 'add_expense'];
for (const r of rpcs) if (QUEUE.includes(r.name)) r.params = new Set([...r.params, 'p_offline']);

describe('T-05 schemi zod', () => {
  test('TC-253 [T-05] elenco delle RPC letto da 07', () => {
    expect(rpcs.length).toBeGreaterThanOrEqual(40);
  });

  test.each(rpcs.map((r) => [r.name, r] as const))('TC-253 [T-05] schema di %s', (_n, r) => {
    const s = rpcSchemas[r.name];
    expect(s, `manca lo schema di ${r.name}`).toBeDefined();
    const keys = Object.keys(s!.shape);
    for (const k of keys) {
      expect(k.startsWith('p_'), `${r.name}.${k}`).toBe(true);
      expect(r.params.has(k), `${r.name}.${k} non è in 07`).toBe(true);
    }
    if (r.params.size) expect(keys.length).toBeGreaterThan(0);
  });
});
