// Solo database locale e CI (docs/02: "Nel database di test e in CI: alter database ... set app.test_mode = 'on'").
// In Supabase il ruolo postgres non è superuser e non può impostare parametri personalizzati a livello di database:
// gli si dà il permesso, una volta, con il superuser locale supabase_admin. Il permesso è del cluster e resta dopo
// `supabase db reset`. Mai in staging o produzione: lì app.test_mode non deve esistere (07 regola 7).
import { execFileSync, execSync } from 'node:child_process';

const st = JSON.parse(execSync('pnpm exec supabase status -o json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
const url = new URL(st.DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres');
if (!['127.0.0.1', 'localhost'].includes(url.hostname)) throw new Error('db:test-mode solo sul database locale');
url.username = 'supabase_admin';
execFileSync('psql', [url.toString(), '-v', 'ON_ERROR_STOP=1', '-c', 'grant set on parameter app.test_mode, app.now to postgres'], { stdio: 'inherit' });
console.log('app.test_mode e app.now impostabili da postgres (solo locale)');
