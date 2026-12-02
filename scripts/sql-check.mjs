// Controllo di sintassi dei file SQL (test pgTAP, migrazioni) con il parser di Postgres: in locale non c'è un database (RISPOSTE B2).
// Un file incluso che non esiste ancora (lo crea il suo ticket, es. supabase/scripts/export_person.sql) vale vuoto.
// Un comando psql in fondo alla riga (\gset) viene tolto.
// Le righe "\ir file" vengono sostituite dal file incluso; gli altri comandi psql vengono tolti.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parse } from 'libpg-query';

const BS = String.fromCharCode(92);
// variabili psql (:'nome', :"nome", :nome) → un valore qualsiasi; i cast (::tipo) restano
const psqlVars = (l) => l.replace(/(?<=[\s(,=]):'\w+'/g, "'0'").replace(/(?<=[\s(,=]):[a-z_]\w*(?=[\s),;]|$)/gi, "'0'");
const expand = (f) =>
  (existsSync(f) ? readFileSync(f, 'utf8') : '')
    .split('\n')
    .map((l) => (l.startsWith(BS + 'ir ') ? expand(resolve(dirname(f), l.slice(4).trim())) : l.startsWith(BS) ? '' : psqlVars(l.replace(/\\(gset|g)\s*$/, ';'))))
    .join('\n');

const dirs = process.argv.slice(2).length ? process.argv.slice(2) : ['supabase/tests', 'supabase/migrations', 'supabase'];
let bad = 0;
let n = 0;
for (const d of dirs) {
  let files;
  try {
    files = readdirSync(d)
      .filter((f) => f.endsWith('.sql'))
      .map((f) => join(d, f));
  } catch {
    continue;
  }
  for (const f of files) {
    n++;
    try {
      await parse(expand(f));
    } catch (e) {
      bad++;
      console.log(`✗ ${f}: ${e.message}`);
    }
  }
}
console.log(bad ? `${bad}/${n} file con errori di sintassi` : `${n} file SQL: sintassi ok`);
process.exit(bad ? 1 : 0);
