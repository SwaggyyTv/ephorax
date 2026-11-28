// Genera sviluppo/PIANO.md (Parte C) da docs/14, dal catalogo dei test e da sviluppo/piano-dati.mjs.
// `node scripts/piano.mjs` scrive il file; `node scripts/piano.mjs check` controlla che sia aggiornato
// e che ogni test del catalogo sia in un solo ticket del piano.
import { readFileSync, writeFileSync } from 'node:fs';
import { tests, tickets } from '../sviluppo/catalogo-test.mjs';
import { piano } from '../sviluppo/piano-dati.mjs';

const d14 = readFileSync('docs/14-piano-di-lavoro.md', 'utf8').split('\n');
const info = {};
for (let i = 0; i < d14.length; i++) {
  const m = d14[i].match(/^\*\*(T-\d+b?) (.+?)\*\*(.*)$/);
  if (!m) continue;
  const leggi = d14.slice(i + 1).find((l) => l.startsWith('Leggi:')) ?? '';
  const fatto = d14.slice(i + 1).find((l) => l.startsWith('Fatto quando:')) ?? '';
  const body = leggi.replace(/^Leggi: /, '');
  // "Leggi: 05 R-80, R-81; 09 A-07. Resto" → sezioni = fino al primo ". " seguito da maiuscola o backtick
  const cut = body.search(/\.\s+(?=[A-Z`])/);
  info[m[1]] = {
    titolo: m[2],
    leggi: cut >= 0 ? body.slice(0, cut) : body.replace(/:$/, ''),
    // T-08: l'elenco numerato dei prototipi segue la riga Leggi
    produce: [cut >= 0 ? body.slice(cut + 1).trim() : '', ...d14.slice(i + 2, d14.indexOf(fatto, i)).filter((l) => /^\d\. /.test(l))].join(' '),
    fatto: fatto.replace(/^Fatto quando: /, ''),
  };
}

const LAYER = {
  unit: 'unit', build: 'build', ci: 'ci', pgTAP: 'db', integ: 'integ', edge: 'edge', 'e2e-admin': 'e2e-admin',
  pwa: 'pwa', 'e2e-mobile': 'maestro', manuale: 'manuale',
};
const layers = (tipo) => tipo.split('+').map((x) => LAYER[x] ?? x);

const out = [];
out.push('# Piano di sviluppo (Parte C)', '');
out.push('Generato da `node scripts/piano.mjs` da `docs/14`, dal catalogo dei test (`sviluppo/catalogo-test.mjs`, vedi `TEST.md`) e da `sviluppo/piano-dati.mjs` (dipendenze e rischi). Non modificare a mano: si cambiano le fonti e si rigenera.', '');
out.push(`Ticket: ${tickets.length}. Test: ${tests.length} (${tests.filter((t) => t.tipo !== 'manuale').length} automatici, ${tests.filter((t) => t.tipo === 'manuale').length} manuali). Ogni test appartiene a un solo ticket.`, '');

out.push('## Ordine', '');
out.push('Quello di `docs/14`: ' + tickets.join(' → ') + '.', '');
out.push('Unico scostamento previsto, per non restare fermo ad aspettare Andrea: le prove di T-08 su dispositivi e servizi veri (TC-277, TC-278, TC-280) e quelle che chiedono accessi (TC-273, TC-279, TC-281, TC-405) si preparano e si lasciano in `PER-ANDREA.md`; intanto si va avanti con T-10…T-23, che non dipendono dal loro esito. T-24 (push) e T-31b (PDF e backup) aspettano l\'esito delle prove che li riguardano. Se arriva tardi, si fanno prima T-25…T-26 e T-30…T-31, che non ne dipendono; ogni cambio d\'ordine va in `DECISIONI.md`.', '');

out.push('## CI: cosa gira e quando', '');
out.push('- **A ogni push (job `gate`)**: lint, typecheck, `pnpm audit`, controllo del catalogo e della copertura, `sql:check`; poi i test dei ticket già fatti (`sviluppo/ticket-fatti.json`) per gli strati unit, build, db, integ, edge, e2e-admin, pwa. Lo stack Supabase parte solo se un ticket fatto ha test di database, Edge o e2e (`scripts/needs.mjs`).');
out.push('- **Maestro su emulatore Android (job `maestro`)**: consuma molti minuti (emulatore + build). Gira solo su `main` e con `workflow_dispatch`, e solo se un ticket fatto ha flussi Maestro. Durante un ticket con flussi Maestro lo lancio a mano una volta prima di chiuderlo, non a ogni push.');
out.push('- **Tutti i test (job `all`)**: su `main` e a mano; può restare rosso finché i ticket non sono tutti fatti.');
out.push('- **Con accessi esterni** (TC-273, 279, 281, 405 e le prove su dispositivo): fuori dal gate finché il secret non c\'è; i backup in `backup.yml` (T-31b) contro staging.');
out.push('- **Risparmio minuti**: `concurrency` annulla i run vecchi dello stesso ramo; si lavora su un ramo per ticket e si fa push quando un gruppo di modifiche è pronto, non a ogni riga.', '');

for (const id of tickets) {
  const i = info[id];
  const p = piano[id];
  if (!i) throw new Error(`${id} non trovato in docs/14`);
  if (!p) throw new Error(`${id} manca in piano-dati.mjs`);
  const ts = tests.filter((t) => t.t === id);
  out.push(`## ${id} ${i.titolo}`, '');
  out.push(`- **Leggi**: ${i.leggi}.`);
  if (i.produce) out.push(`- **Produce**: ${i.produce}`);
  out.push(`- **Fatto quando** (docs/14): ${i.fatto}`);
  const auto = ts.filter((t) => t.tipo !== 'manuale');
  const man = ts.filter((t) => t.tipo === 'manuale');
  const byLayer = {};
  for (const t of auto) for (const l of layers(t.tipo)) (byLayer[l] ??= []).push(t.id + (t.acc ? '*' : ''));
  out.push(`- **Test automatici** (${auto.length}): ` + (Object.entries(byLayer).map(([l, xs]) => `${l}: ${[...new Set(xs)].join(', ')}`).join(' · ') || 'nessuno'));
  if (man.length) out.push(`- **Prove manuali** (${man.length}): ${man.map((t) => t.id + (t.acc ? '*' : '')).join(', ')}`);
  const acc = [...new Set(ts.flatMap((t) => (t.acc ? t.acc.split(',') : [])))];
  out.push(`- **Dipende da**: ${p.dip}${acc.length ? ` Accessi chiesti dai test: ${acc.join(', ')}.` : ''}`);
  out.push('- **Rischi e come verificarli presto**:');
  for (const r of p.rischi) out.push(`  - ${r}`);
  out.push('');
}
out.push('`*` = richiede un accesso esterno o Andrea (vedi `PER-ANDREA.md`); fuori dal gate finché non c\'è.', '');

// controlli
const seen = new Map();
for (const t of tests) {
  if (!tickets.includes(t.t)) throw new Error(`${t.id}: ticket ${t.t} non nel piano`);
  if (seen.has(t.id) && seen.get(t.id) !== t.t) throw new Error(`${t.id} in due ticket`);
  seen.set(t.id, t.t);
}
const text = out.join('\n');
if (process.argv[2] === 'check') {
  if (readFileSync('sviluppo/PIANO.md', 'utf8') !== text) {
    console.error('PIANO.md non aggiornato: node scripts/piano.mjs');
    process.exit(1);
  }
  console.log('piano ok');
} else {
  writeFileSync('sviluppo/PIANO.md', text);
  console.log(`PIANO.md: ${tickets.length} ticket, ${tests.length} test`);
}
