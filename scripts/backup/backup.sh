#!/usr/bin/env bash
# Backup notturno (docs/02 Rilascio, Backup; docs/15 Backup e ripristino). T-08 punto 6, TC-281.
# 1. Database in tre file (ruoli, schema, dati con --data-only --use-copy) con `supabase db dump --remote`.
# 2. File dei bucket `receipts` e `archives` (scripts/backup/files.mjs), con un manifesto (chiave, sha256).
# 3. Tutto compresso e cifrato con age (AGE_RECIPIENT) prima di uscire dal runner; caricato su R2 con wrangler.
# 4. Se tutto è andato bene, la riga job_runs(job = 'backup', run_key = giorno) (docs/02: avviso backup_missing).
# Prototipo di T-08: copia tutti i file a ogni giro. La copia incrementale e archive_backed_up_at arrivano con T-31b
# (supabase/scripts/storage-backup-lib.ts).
# Variabili: SB_URL, SB_SERVICE, SB_DB_PASSWORD, AGE_RECIPIENT, R2_BACKUP_BUCKET, CLOUDFLARE_API_TOKEN,
# CLOUDFLARE_ACCOUNT_ID, SUPABASE_ACCESS_TOKEN. Facoltativa BACKUP_DAY (AAAA-MM-GG, di solito oggi in UTC).
set -euo pipefail
for k in SB_URL SB_SERVICE SB_DB_PASSWORD AGE_RECIPIENT R2_BACKUP_BUCKET; do [ -n "${!k:-}" ] || { echo "manca $k" >&2; exit 1; }; done

DAY="${BACKUP_DAY:-$(date -u +%F)}"
WORK="${RUNNER_TEMP:-/tmp}/backup-$DAY"
rm -rf "$WORK" && mkdir -p "$WORK/db" "$WORK/files"
REF=$(node -e 'console.log(new URL(process.env.SB_URL).hostname.split(".")[0])')
SB="pnpm exec supabase"

r2put() { # r2put <chiave> <file>
  pnpm --filter @ephorax/admin exec wrangler r2 object put "$R2_BACKUP_BUCKET/$1" --file "$2" --remote --content-type application/octet-stream > /dev/null
}
seal() { # seal <file>: gzip + age, lascia <file>.gz.age
  gzip -9 -n -f "$1"
  age -r "$AGE_RECIPIENT" -o "$1.gz.age" "$1.gz"
  rm -f "$1.gz"
}

echo "== database ($REF, $DAY)"
$SB link --project-ref "$REF" > /dev/null
node scripts/backup/files.mjs counts "$WORK/db/counts.json" # conteggi per la prova di ripristino
$SB db dump --remote --password "$SB_DB_PASSWORD" --role-only -f "$WORK/db/roles.sql"
$SB db dump --remote --password "$SB_DB_PASSWORD" -f "$WORK/db/schema.sql"
# tabelle interne di Storage (vettori, iceberg, analytics, cicli di vita): vuote e non scrivibili da `postgres`
# in un progetto nuovo, quindi fuori dal dump dei dati (il ripristino si fa con l'utente postgres, 15)
X=storage.buckets_vectors,storage.vector_indexes,storage.iceberg_namespaces,storage.iceberg_tables,storage.buckets_analytics,storage.bucket_lifecycle_states,storage.lifecycle_abandoned_artifacts
$SB db dump --remote --password "$SB_DB_PASSWORD" --data-only --use-copy -x "$X" -f "$WORK/db/data.sql"
ls -l "$WORK/db"

echo "== file"
node scripts/backup/files.mjs download "$WORK/files"

echo "== cifratura e caricamento su R2"
# i dump del primo del mese vanno anche sotto db/monthly/ (13 mesi); gli altri restano 30 giorni (regole del bucket)
PREFIXES="db/daily/$DAY"
[ "${DAY:8:2}" = "01" ] && PREFIXES="$PREFIXES db/monthly/$DAY"
for f in roles.sql schema.sql data.sql counts.json; do
  seal "$WORK/db/$f"
  for p in $PREFIXES; do r2put "$p/$f.gz.age" "$WORK/db/$f.gz.age"; done
done
n=0
while IFS=$'\t' read -r key sha; do
  [ -n "$key" ] || continue
  age -r "$AGE_RECIPIENT" -o "$WORK/files/obj.age" "$WORK/files/$key"
  r2put "files/$key.age" "$WORK/files/obj.age"
  n=$((n + 1))
done < "$WORK/files/manifest.tsv"
cp "$WORK/files/manifest.tsv" "$WORK/manifest.tsv"
seal "$WORK/manifest.tsv"
r2put "manifests/$DAY.tsv.gz.age" "$WORK/manifest.tsv.gz.age"
echo "file caricati: $n"

echo "== job_runs"
node scripts/backup/files.mjs record "$DAY"
echo "backup $DAY completato"
