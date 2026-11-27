// Copertura del catalogo (Parte B, punto 1): ogni R-xx, M-xx, A-xx, codice di errore e RPC di 07 compare in almeno un test.
import { readFileSync } from 'node:fs';
import { tests } from '../sviluppo/catalogo-test.mjs';
const blob = tests.map(t => [t.fonte, t.titolo, t.d, t.q, t.a].join(' ')).join('\n');
const grab = (f, re) => [...new Set(readFileSync(f, 'utf8').match(re) || [])];
const rx = (s) => s.replace(/[-]/g,'\-');
const sets = {
  R: grab('docs/05-regole-di-business.md', /R-\d+b?/g),
  M: grab('docs/08-schermate-mobile.md', /M-\d+b?/g),
  A: grab('docs/09-schermate-admin.md', /A-\d+/g),
  ERR: ['NOT_AUTHENTICATED','FORBIDDEN','NOT_FOUND','INVALID_STATE','VALIDATION','CONFLICTS','SERVICE_NOT_OPEN','NO_CURRENT_SHIFT','ALREADY_CLOCKED_IN','MONTH_CLOSED','OPEN_ENTRIES','SHIFT_HAS_ENTRIES','SHIFT_STARTED','REPORT_LOCKED','REPORT_EMPTY','NOTHING_SELECTED','RECEIPT_REQUIRED','SWAP_BLOCKED','REASON_REQUIRED','FUTURE_TIME','STALE','ASSIGNMENT_HAS_ENTRY','REPORT_TOO_EARLY','SELF_DECISION','LAST_ADMIN'],
};
const rpcs = [...new Set([...readFileSync('docs/07-api.md', 'utf8').matchAll(/^### (.+)$/gm)].flatMap((m) => [...m[1].matchAll(/`([a-z_]+)`/g)].map((x) => x[1])))];
sets.RPC = rpcs;
for (const [k, list] of Object.entries(sets)) {
  const miss = list.filter(x => !new RegExp('(^|[^A-Za-z0-9_-])' + rx(x) + '(?![0-9a-z_])').test(blob));
  console.log(k, list.length, 'mancanti:', miss.join(' ') || 'nessuno'); if (miss.length) process.exitCode = 1;
}
