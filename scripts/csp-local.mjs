// Prova locale dei siti statici (pnpm preview, e2e in CI): aggiunge a connect-src del _headers copiato nel build
// l'indirizzo di Supabase locale (http://127.0.0.1:54321 e ws://), che la CSP di 15 non comprende.
// Con un Supabase *.supabase.co (staging, produzione) non cambia niente. Uso: node scripts/csp-local.mjs <cartella build> <VARIABILE_URL>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [dir, envName] = process.argv.slice(2);
const file = join(dir, '_headers');
const raw = process.env[envName] ?? '';
if (!existsSync(file) || !raw) process.exit(0);
const u = new URL(raw);
if (u.hostname.endsWith('.supabase.co') || !['127.0.0.1', 'localhost', '10.0.2.2'].includes(u.hostname)) process.exit(0);
const http = u.origin;
const ws = http.replace(/^http/, 'ws');
const src = readFileSync(file, 'utf8');
if (src.includes(` ${http} `)) process.exit(0);
writeFileSync(file, src.replace(/connect-src 'self'/, `connect-src 'self' ${http} ${ws}`));
console.log(`csp-local: ${http} aggiunto a connect-src di ${file}`);
