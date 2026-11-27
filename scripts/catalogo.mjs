// Generatore e controllo del catalogo dei test (Parte B).
//   node scripts/catalogo.mjs md     → scrive sviluppo/TEST.md e la sezione TC-200+ di docs/13
//   node scripts/catalogo.mjs check  → ogni test automatico esiste nel file indicato con il suo ID
//   node scripts/catalogo.mjs ids T-03 [T-04 ...] → ID dei test dei ticket indicati (per test:gate)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tests, tickets } from '../sviluppo/catalogo-test.mjs';

const cmd = process.argv[2];
const AUTO = (t) => t.tipo !== 'manuale';
const files = (t) => t.file.split(' · ').map((f) => f.trim()).filter(Boolean);

if (cmd === 'md') {
  const out = ['# Test di Ephorax', '',
    'Generato da `sviluppo/catalogo-test.mjs` con `node scripts/catalogo.mjs md`. Non modificare a mano.', '',
    `Totale: ${tests.length} test (${tests.filter(AUTO).length} automatici, ${tests.filter((t) => !AUTO(t)).length} manuali). ` +
    `Con accesso esterno (fuori dal gate finché non arriva): ${tests.filter((t) => t.acc).length}.`, '',
    'Tipi: `unit` Vitest · `pgTAP` database · `integ` RPC via supabase-js · `edge` Edge Functions (Deno) · `e2e-admin` Playwright sul pannello · ' +
    '`e2e-mobile` Maestro su Android · `pwa` Playwright WebKit sull\'export web · `build` controllo su build e configurazione · `ci` passo di CI · `manuale` in `PER-ANDREA.md`.', ''];
  for (const tk of tickets) {
    const rows = tests.filter((t) => t.t === tk);
    if (!rows.length) continue;
    out.push(`## ${tk}`, '', '| ID | Tipo | Cosa | Fonte | File | Accesso |', '|---|---|---|---|---|---|');
    for (const r of rows) out.push(`| ${r.id} | ${r.tipo} | ${r.titolo.replace(/\|/g, '\\|')} | ${r.fonte} | ${r.file ? '`' + r.file + '`' : ''} | ${r.acc ?? ''} |`);
    out.push('');
  }
  writeFileSync('sviluppo/TEST.md', out.join('\n'));

  // Sezione di docs/13 con i casi nuovi (TC-200+), formato Dato/Quando/Allora.
  const doc = 'docs/13-test-e-accettazione.md';
  const MARK = '## Casi aggiunti durante lo sviluppo';
  let txt = readFileSync(doc, 'utf8');
  const i = txt.indexOf(MARK);
  if (i >= 0) txt = txt.slice(0, i).trimEnd() + '\n';
  const nuovi = tests.filter((t) => /^TC-(\d+)/.test(t.id) && Number(t.id.slice(3)) >= 200 && t.d);
  const sez = ['', MARK, '', 'Casi scritti nella Parte B per coprire ciò che i documenti chiedono e i casi sopra non verificano. Fonte e file in `sviluppo/TEST.md`.', ''];
  for (const tk of tickets) {
    const rows = nuovi.filter((t) => t.t === tk);
    if (!rows.length) continue;
    sez.push(`### ${tk}`, '', '| ID | Dato | Quando | Allora |', '|---|---|---|---|');
    for (const r of rows) sez.push(`| ${r.id} | ${r.d} | ${r.q} | ${r.a} |`.replace(/\n/g, ' '));
    sez.push('');
  }
  writeFileSync(doc, txt + sez.join('\n'));
  console.log(`TEST.md: ${tests.length} righe; docs/13: ${nuovi.length} casi nuovi`);
} else if (cmd === 'check') {
  let bad = 0;
  for (const t of tests.filter(AUTO)) {
    if (t.tipo === 'ci') continue; // controllati leggendo il workflow in TC-403/TC-418 e in CI
    for (const f of files(t)) {
      if (!existsSync(f)) { console.log(`manca il file ${f} (${t.id})`); bad++; continue; }
      const re = new RegExp(t.id.replace('-', '[-_]') + '(?![0-9a-z])', 'i');
      if (!re.test(readFileSync(f, 'utf8'))) { console.log(`${t.id} non citato in ${f}`); bad++; }
    }
  }
  console.log(bad ? `${bad} problemi` : 'catalogo ok');
  process.exit(bad ? 1 : 0);
} else if (cmd === 'ids') {
  const want = new Set(process.argv.slice(3));
  console.log(tests.filter((t) => want.has(t.t) && AUTO(t) && !t.acc).map((t) => t.id).join('\n'));
} else {
  console.log('uso: node scripts/catalogo.mjs md|check|ids T-xx...');
  process.exit(2);
}
