// psql per gli strumenti di test (db:test-mode, e2e-support, e2e-control). In CI c'è psql sul runner; sul PC di
// sviluppo, se psql non c'è, si usa quello dentro il container del database locale (docker exec). Solo database locale.
import { execFileSync, spawnSync } from 'node:child_process';

let hasPsql;
const localPsql = () => (hasPsql ??= spawnSync('psql', ['--version'], { stdio: 'ignore' }).status === 0);

/** Come execFileSync('psql', [url, ...args], opts). */
export function psql(url, args, opts = {}) {
  if (localPsql()) return execFileSync('psql', [url, ...args], opts);
  const u = new URL(url);
  if (!['127.0.0.1', 'localhost'].includes(u.hostname)) throw new Error('psql via docker solo sul database locale');
  const container = process.env.SUPABASE_DB_CONTAINER ?? 'supabase_db_Ephorax';
  return execFileSync(
    'docker',
    ['exec', '-i', '-e', `PGPASSWORD=${decodeURIComponent(u.password)}`, container, 'psql', '-h', '127.0.0.1', '-p', '5432', '-U', decodeURIComponent(u.username), '-d', u.pathname.slice(1) || 'postgres', ...args],
    opts,
  );
}
