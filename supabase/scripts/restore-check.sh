#!/usr/bin/env bash
# TC-404 [T-31b] prova di ripristino in CI (02 Rilascio, Backup; 15 Backup e ripristino): il DB locale con il seed in tre
# file (ruoli, schema, dati con --data-only --use-copy), poi scripts/backup/restore-check.sh li ripristina su un progetto
# vuoto con session_replication_role = replica in una transazione e confronta i conteggi per tabella.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
W="${RUNNER_TEMP:-/tmp}/restore-src"
rm -rf "$W" && mkdir -p "$W/db"
SB="npx -y supabase"
[ -x "$ROOT/node_modules/.bin/supabase" ] && SB="$ROOT/node_modules/.bin/supabase"
URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres"
X=storage.buckets_vectors,storage.vector_indexes,storage.iceberg_namespaces,storage.iceberg_tables,storage.buckets_analytics,storage.bucket_lifecycle_states,storage.lifecycle_abandoned_artifacts
$SB db dump --db-url "$URL" --role-only -f "$W/db/roles.sql"
$SB db dump --db-url "$URL" -f "$W/db/schema.sql"
$SB db dump --db-url "$URL" --data-only --use-copy -x "$X" -f "$W/db/data.sql"
# conteggi del database di partenza, nello stesso formato del confronto
MSYS_NO_PATHCONV=1 docker exec supabase_db_Ephorax psql -U postgres -At -c "
  select 'public.' || c.relname || '=' || (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p')
  union all select 'auth.users=' || count(*) from auth.users" |
  node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const o={};for(const l of s.trim().split("\n")){const i=l.lastIndexOf("=");o[l.slice(0,i)]=Number(l.slice(i+1));}process.stdout.write(JSON.stringify(o,null,2)+"\n");})' > "$W/counts.json"
bash "$ROOT/scripts/backup/restore-check.sh" "$W"
