// Dice se il gate (o all) ha file in uno strato: serve alla CI per non accendere DB, browser o emulatore senza motivo.
// Usa la stessa assegnazione agli strati di test-run.mjs (per esempio TC-207, controllo 'ci' in Vitest, va in 'integ').
import { readFileSync } from 'node:fs';
import { tests, tickets } from '../sviluppo/catalogo-test.mjs';
import { LAYER_OF } from './test-run.mjs';
export function needs(mode, layer) {
  let set = new Set(tickets);
  if (mode === 'gate') {
    const st = JSON.parse(readFileSync('sviluppo/ticket-fatti.json', 'utf8'));
    set = new Set([...st.fatti, ...(st.in_corso ? [st.in_corso] : [])]);
  }
  return tests.some(
    (t) =>
      set.has(t.t) &&
      !t.acc &&
      t.tipo !== 'manuale' &&
      t.file.split(' · ').some((f) => LAYER_OF(t.tipo, f.trim()) === layer),
  );
}
