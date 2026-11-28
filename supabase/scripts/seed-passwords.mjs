// T-04 (RISPOSTE secondo giro, 3): imposta la password degli utenti del seed da SEED_PASSWORD.
// Solo sullo stack locale (supabase start) e in CI: URL e service role vengono da `supabase status`, mai da un file.
// La password non va nel repository né nel log.
import { execSync } from 'node:child_process';

const pw = process.env.SEED_PASSWORD;
if (!pw || pw.length < 10) {
  console.error('SEED_PASSWORD mancante o più corta di 10 caratteri (docs/15, Accesso)');
  process.exit(1);
}
const st = JSON.parse(execSync('pnpm exec supabase status -o json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
const api = st.API_URL;
const key = st.SERVICE_ROLE_KEY;
const host = new URL(api).hostname;
if (!['127.0.0.1', 'localhost'].includes(host)) throw new Error('db:seed-passwords solo sullo stack locale');

const h = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
const res = await fetch(`${api}/rest/v1/profiles?select=id`, { headers: h });
if (!res.ok) throw new Error(`profiles: ${res.status} ${await res.text()}`);
const ids = (await res.json()).map((r) => r.id);
for (const id of ids) {
  const r = await fetch(`${api}/auth/v1/admin/users/${id}`, { method: 'PUT', headers: h, body: JSON.stringify({ password: pw }) });
  if (!r.ok) throw new Error(`password di ${id}: ${r.status} ${await r.text()}`);
}
console.log(`password impostate per ${ids.length} utenti del seed`);
