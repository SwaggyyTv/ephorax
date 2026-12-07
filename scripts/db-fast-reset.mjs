// Ripristino veloce del database locale ai dati del seed, per gli e2e (e2e-support resetDb, e2e-control /reset).
// `supabase db reset` ricrea il database e riavvia i servizi: più di un minuto per ogni test. Qui il reset completo si fa
// una volta sola; poi si salvano i dati (pg_dump --data-only di public, auth, storage) e ogni ripristino svuota quelle
// tabelle e ricarica i dati in una transazione: pochi secondi. La copia salvata dipende da migrazioni, seed e password
// del seed: se cambiano, si rifà il reset completo. Solo database locale e CI (come db:test-mode).
// Uso: node scripts/db-fast-reset.mjs [--full | --snapshot]  (--snapshot: in CI subito dopo supabase start + seed)
import { execFileSync, execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(import.meta.url), '../..');
const SCHEMAS = ['public', 'auth', 'storage'];
// tabelle delle migrazioni dei servizi: non sono dati e non si toccano
const KEEP = ['auth.schema_migrations', 'storage.migrations'];

const container = () =>
  process.env.SUPABASE_DB_CONTAINER ??
  execSync('docker ps --format "{{.Names}}"', { encoding: 'utf8' })
    .split(/\r?\n/)
    .find((n) => n.startsWith('supabase_db_'));

function dbExec(args, input) {
  // superuser locale del container: serve per session_replication_role (niente trigger durante il ricaricamento)
  return execFileSync('docker', ['exec', '-i', container(), ...args], { input, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] });
}
const psqlAdmin = (sql) => dbExec(['psql', '-U', 'supabase_admin', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qAt'], sql);

function snapshotKey() {
  const h = createHash('sha256');
  const mig = join(ROOT, 'supabase/migrations');
  for (const f of readdirSync(mig).sort()) h.update(f).update(readFileSync(join(mig, f)));
  for (const f of ['supabase/seed.sql', 'supabase/scripts/seed-passwords.mjs', 'scripts/db-test-mode.mjs']) {
    const p = join(ROOT, f);
    if (existsSync(p)) h.update(f).update(readFileSync(p));
  }
  h.update(process.env.SEED_PASSWORD ?? '').update(process.env.SEED_TOTP_SECRET ?? '');
  return h.digest('hex').slice(0, 16);
}

function fullReset(file) {
  execSync('pnpm exec supabase db reset && pnpm db:test-mode && pnpm db:seed-passwords', { cwd: ROOT, stdio: 'pipe' });
  snapshot(file);
}

function snapshot(file) {
  // I job di pg_cron girano finché il test mode è spento (app_test_mode): in CI la copia si salva subito dopo
  // `supabase start`, e se nel frattempo scatta un multiplo di 10 minuti job_overtime scrive una notifica vera (con
  // l'ora vera) che poi torna a ogni ripristino: TC-371 ne contava 4 invece di 3 (07/12/2026). Il seed non ha
  // notifiche né job_runs: si accende il test mode e si svuotano prima di salvare.
  psqlAdmin(`alter database postgres set app.test_mode = 'on'; delete from public.notifications; delete from public.job_runs;`);
  const dump = dbExec(['pg_dump', '-U', 'supabase_admin', '-d', 'postgres', '--data-only', ...SCHEMAS.flatMap((s) => ['-n', s]), ...KEEP.flatMap((t) => ['-T', t])]);
  writeFileSync(file, dump);
}

function fastRestore(file) {
  const tables = psqlAdmin(
    `select format('%I.%I', schemaname, tablename) from pg_tables where schemaname in (${SCHEMAS.map((s) => `'${s}'`).join(',')}) and format('%s.%s', schemaname, tablename) not in (${KEEP.map((t) => `'${t}'`).join(',')});`,
  )
    .split('\n')
    .filter(Boolean);
  const sql = [
    'begin;',
    'set session_replication_role = replica;',
    `truncate ${tables.join(', ')} restart identity cascade;`,
    readFileSync(file, 'utf8'),
    'set session_replication_role = origin;',
    'commit;',
    // come dopo un reset completo: niente orologio fermo; le connessioni di PostgREST si chiudono (sessioni vecchie)
    `alter database postgres reset app.now;`,
    `select pg_terminate_backend(pid) from pg_stat_activity where usename = 'authenticator';`,
  ].join('\n');
  psqlAdmin(sql);
}

const snapshotFile = () => {
  const dir = join(ROOT, 'supabase/.temp/fast-reset');
  mkdirSync(dir, { recursive: true });
  return join(dir, `${snapshotKey()}.sql`);
};

/** Salva i dati attuali come copia di partenza: solo su un database appena creato con seed e password (CI dopo start). */
export function saveSnapshot() {
  snapshot(snapshotFile());
}

export function resetDatabase({ full = false } = {}) {
  const file = snapshotFile();
  if (full || !existsSync(file)) return fullReset(file);
  try {
    fastRestore(file);
  } catch {
    // copia non più valida (schema cambiato fuori dalle migrazioni, container nuovo): reset completo
    fullReset(file);
  }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('scripts/db-fast-reset.mjs')) {
  const t0 = Date.now();
  if (process.argv.includes('--snapshot')) saveSnapshot();
  else resetDatabase({ full: process.argv.includes('--full') });
  console.log(`database di test ripristinato in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
