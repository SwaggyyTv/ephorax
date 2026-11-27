// Dice se il gate (o all) ha file in uno strato: serve alla CI per non accendere DB, browser o emulatore senza motivo.
import { readFileSync } from 'node:fs';
import { tests, tickets } from '../sviluppo/catalogo-test.mjs';
const PREFIX = { db: 'supabase/tests/', integ: 'supabase/tests-integ/', edge: 'supabase/functions/_tests/', 'e2e-admin': 'apps/admin/e2e/', pwa: 'apps/mobile/e2e/pwa/', maestro: 'apps/mobile/e2e/maestro/' };
export function needs(mode, layer) {
  let set = new Set(tickets);
  if (mode === 'gate') {
    const st = JSON.parse(readFileSync('sviluppo/ticket-fatti.json', 'utf8'));
    set = new Set([...st.fatti, ...(st.in_corso ? [st.in_corso] : [])]);
  }
  return tests.some((t) => set.has(t.t) && !t.acc && t.tipo !== 'manuale' && t.file.split(' · ').some((f) => f.trim().startsWith(PREFIX[layer])));
}
