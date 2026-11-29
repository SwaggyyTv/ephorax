#!/usr/bin/env bash
# Prova di ripristino (docs/15 Backup e ripristino; T-08 punto 6, TC-281).
# Ripristina i tre file del database su un progetto vuoto (stack Supabase locale senza migrazioni: solo Auth e Storage,
# come un progetto nuovo) con la procedura di 15: ruoli, schema, poi i dati con session_replication_role = replica,
# in una sola transazione. Poi confronta i conteggi con quelli presi al momento del backup e controlla i file.
#   restore-check.sh <cartella>
# <cartella> contiene db/{roles,schema,data}.sql, counts.json e, se c'è, files/manifest.tsv con i file decifrati in files/.
# Variabile facoltativa RESTORE_PORT_SHIFT (default 1000): sposta le porte dello stack di prova, così può girare
# accanto allo stack di sviluppo.
set -euo pipefail
# Git Bash su Windows: MSYS_NO_PATHCONV=1 sui comandi docker, così i percorsi del container restano come sono
SRC=$(cd "$1" && (pwd -W 2>/dev/null || pwd))
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
SHIFT="${RESTORE_PORT_SHIFT:-1000}"
WD="${RUNNER_TEMP:-/tmp}/restore-project"
rm -rf "$WD" && mkdir -p "$WD/supabase"
SB="npx -y supabase"
[ -x "$ROOT/node_modules/.bin/supabase" ] && SB="$ROOT/node_modules/.bin/supabase"

# progetto vuoto: stessa configurazione, nome diverso, porte spostate, nessuna migrazione né seed
node -e '
const fs = require("fs");
const src = fs.readFileSync(process.argv[1], "utf8").replace(/^\s*\/\/.*$/gm, "");
const c = new Function("return (" + src + ")")();
const shift = Number(process.argv[3]);
c.project_id = "ephorax-restore";
const walk = (o) => { for (const [k, v] of Object.entries(o)) { if (v && typeof v === "object") walk(v); else if (/port$/i.test(k) && typeof v === "number") o[k] = v + shift; } };
walk(c);
if (c.db && c.db.seed) c.db.seed.enabled = false;
fs.writeFileSync(process.argv[2], JSON.stringify(c, null, 2));
' "$ROOT/supabase/config.jsonc" "$WD/supabase/config.json" "$SHIFT"

cleanup() { $SB stop --workdir "$WD" --no-backup > /dev/null 2>&1 || true; }
trap cleanup EXIT
echo "== progetto vuoto"
$SB start --workdir "$WD" -x studio,imgproxy,vector,logflare,realtime,edge-runtime,postgres-meta,mailpit,supavisor > /dev/null
DB=supabase_db_ephorax-restore

echo "== ripristino (una transazione)"
for f in roles schema data; do docker cp "$SRC/db/$f.sql" "$DB:/tmp/$f.sql"; done
MSYS_NO_PATHCONV=1 docker exec -e PGPASSWORD=postgres "$DB" psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -q \
  --single-transaction --variable ON_ERROR_STOP=1 \
  --file /tmp/roles.sql --file /tmp/schema.sql \
  --command 'set session_replication_role = replica' --file /tmp/data.sql > /dev/null

echo "== conteggi"
MSYS_NO_PATHCONV=1 docker exec -e PGPASSWORD=postgres "$DB" psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -At -c "
  select 'public.' || c.relname || '=' || (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p')
  union all select 'auth.users=' || count(*) from auth.users" > "$WD/restored.txt"
node -e '
const fs = require("fs");
const want = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
const got = Object.fromEntries(fs.readFileSync(process.argv[2], "utf8").trim().split("\n").map((l) => { const i = l.lastIndexOf("="); return [l.slice(0, i), Number(l.slice(i + 1))]; }));
// ogni tabella ripristinata deve avere le righe che il backup aveva contato (le viste non si confrontano)
const bad = Object.entries(got).filter(([k, v]) => want[k] !== v).map(([k, v]) => `${k}: backup ${want[k]}, ripristino ${v}`);
console.log(`tabelle confrontate: ${Object.keys(got).length}`);
if (bad.length) { console.error("conteggi diversi:\n" + bad.join("\n")); process.exit(1); }
' "$SRC/counts.json" "$WD/restored.txt"

if [ -f "$SRC/files/manifest.tsv" ]; then
  echo "== file"
  n=0
  while IFS=$'\t' read -r key sha; do
    [ -n "$key" ] || continue
    got=$(sha256sum "$SRC/files/$key" | cut -d' ' -f1)
    [ "$got" = "$sha" ] || { echo "file diverso: $key" >&2; exit 1; }
    n=$((n + 1))
  done < "$SRC/files/manifest.tsv"
  echo "file uguali all'originale: $n"
fi
echo "ripristino riuscito"
