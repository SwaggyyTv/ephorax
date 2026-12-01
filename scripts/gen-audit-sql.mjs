// T-26: copia in SQL i testi del registro (it.json → audit.text, R-90) e le etichette che servono a comporli
// (audit.labels, errors, dogStatus), così shift_history dà lo stesso testo di auditText (packages/shared/src/domain/audit.ts).
// Uso: node scripts/gen-audit-sql.mjs [--check]   (--check: esce con 1 se il file generato non è aggiornato; nel lint/unit)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const it = JSON.parse(readFileSync(join(root, 'packages/shared/i18n/it.json'), 'utf8'));
const out = join(root, 'supabase/migrations/0016_audit_texts.sql');
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;

const tpl = [];
// audit.text: due livelli (gruppo.azione); un oggetto di sole stringhe al terzo livello sono le varianti
for (const [group, actions] of Object.entries(it.audit.text))
  for (const [action, v] of Object.entries(actions)) {
    if (typeof v === 'string') tpl.push([`${group}.${action}`, '', v]);
    else Object.entries(v).forEach(([variant, t]) => tpl.push([`${group}.${action}`, variant, t]));
  }

const labels = [['system', '', it.audit.labels.system]];
for (const g of ['punch', 'format', 'tables'])
  for (const [k, v] of Object.entries(it.audit.labels[g])) labels.push([g, k, v]);
for (const [k, v] of Object.entries(it.errors)) if (typeof v === 'string') labels.push(['error', k, v]);
for (const [k, v] of Object.entries(it.dogStatus)) if (typeof v === 'string') labels.push(['dog', k, v]);

const sql = `-- GENERATO da scripts/gen-audit-sql.mjs da packages/shared/i18n/it.json: non modificare a mano (T-26, R-90).
-- Testi del registro e della cronologia del turno; un cambio dei testi va in una nuova migrazione generata (D-60).

create or replace function audit_template(p_action text, p_variant text default null) returns text
language sql immutable set search_path = pg_catalog as $$
  select coalesce((select v.t from (values
${tpl.map(([a, va, t], i) => `    (${q(a)}, ${q(va)}, ${q(t)}, ${i})`).join(',\n')}
  ) v(a, va, t, ord) where v.a = p_action order by (v.va = coalesce(p_variant, '')) desc, v.ord limit 1), p_action) $$;

create or replace function audit_label(p_group text, p_key text default '') returns text
language sql immutable set search_path = pg_catalog as $$
  select (select v.t from (values
${labels.map(([g, k, t]) => `    (${q(g)}, ${q(k)}, ${q(t)})`).join(',\n')}
  ) v(g, k, t) where v.g = p_group and v.k = coalesce(p_key, '')) $$;

revoke all on function audit_template(text, text), audit_label(text, text) from public, anon, authenticated;
`;

if (process.argv.includes('--check')) {
  let cur = '';
  try {
    cur = readFileSync(out, 'utf8');
  } catch {
    /* manca */
  }
  if (cur !== sql) {
    console.error('0016_audit_texts.sql non è aggiornato: node scripts/gen-audit-sql.mjs');
    process.exit(1);
  }
  console.log('testi del registro in SQL aggiornati');
} else {
  writeFileSync(out, sql);
  console.log(`scritto ${out} (${tpl.length} testi, ${labels.length} etichette)`);
}
