// Server di controllo dei flussi Maestro (solo CI e prove locali, mai in staging o produzione).
// I flussi lo chiamano con runScript, che Maestro esegue sulla macchina dei test (non nell'emulatore): http://127.0.0.1:8788.
//   POST /reset            dati del seed (scripts/db-fast-reset.mjs: reset completo solo la prima volta)
//   POST /now?at=YYYY-MM-DD HH:MM[:SS] orologio del database (app.now, test_mode) e del telefono (adb, ora di Roma)
//   GET  /place?project=VIP-A&m=0    coordinate del progetto spostate di m metri a nord, impostate sul GPS dell'emulatore
//   POST /fixture?name=...           dati di partenza nominati (elenco in FIXTURES)
//   GET  /totp?name=Massimiliano     codice TOTP di prova dell'admin (crea e verifica il fattore la prima volta)
//   POST /screen?on=0|1              spegne o riaccende lo schermo dell'emulatore (e toglie il blocco)
//   POST /volume?keys=up,down,...&wait=ms pressioni "fisiche" dei tasti del volume, in fila (TC-445, D-74)
// Ascolta solo su 127.0.0.1; non accetta SQL libero.
import { execSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import { psql as runPsql } from './psql.mjs';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const status = () => JSON.parse(execSync('pnpm exec supabase status -o json', { cwd: ROOT, encoding: 'utf8' }));
const db = () => status().DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const psql = (q) => runPsql(db(), ['-At', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const S3 = `(select s.id from shifts s join projects p on p.id = s.project_id where p.code_name = 'VIP-A' and (s.starts_at at time zone 'Europe/Rome')::date = '2026-11-26')`;
const uid = (n) => `(select id from profiles where legal_name = '${n}')`;

const FIXTURES = {
  // s3 chiuso per tutti (come tt.close_open_s3)
  'close-s3': [
    `update breaks set ended_at = '2026-11-26 18:00+00' where ended_at is null and shift_id = ${S3}`,
    `update time_entries set clock_out_at = '2026-11-26 18:30+00', closed_by = 'team_leader' where clock_out_at is null and shift_id = ${S3}`,
    `update shifts set service_status = 'closed', service_closed_at = '2026-11-26 18:30+00' where id = ${S3}`,
  ],
  // Marco ha chiesto la fine su s3 (TC-72)
  'marco-end-requested': [`update time_entries set end_requested_at = '2026-11-26 06:35+00' where profile_id = ${uid('Marco Polo')} and shift_id = ${S3}`],
  // SOS di Luca su s3 con id fisso, per aprire ephorax://sos/{id} (TC-71)
  'luca-sos': [
    `insert into sos_events (id, client_op_id, profile_id, shift_id, lat, lng, accuracy_m, device_at) select '00000000-0000-4000-8000-000000000071', gen_random_uuid(), ${uid('Luca Testa')}, ${S3}, p.lat, p.lng, 15, '2026-11-26 06:39+00' from projects p where p.code_name = 'VIP-A'`,
  ],
  // aggiornamento obbligatorio (TC-420)
  'min-android-high': [`update settings set value = '"99.0.0"' where key = 'min_android_version'`],
};

function setPhoneClock(local) {
  // Europe/Rome a novembre e dicembre = UTC+1
  const d = new Date(`${local.replace(' ', 'T')}${/\d:\d\d:\d\d$/.test(local) ? '' : ':00'}+01:00`);
  const p = (n) => String(n).padStart(2, '0');
  const stamp = `${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${d.getUTCFullYear()}.${p(d.getUTCSeconds())}`;
  try {
    // adb root si fa una volta prima di Maestro (android-e2e.sh install): qui riavvierebbe adbd e staccherebbe Maestro
    execSync('adb shell settings put global auto_time 0', { stdio: 'ignore' });
    execSync(`adb shell date -u ${stamp}`, { stdio: 'ignore' });
  } catch {
    // senza adb (prove a mano) resta l'ora del telefono
  }
  return d;
}

// Dispositivo di input con KEY_VOLUMEUP (sull'AVD di prova /dev/input/event13, ma cambia con l'immagine).
let volDev = null;
function volumeDevice() {
  if (volDev) return volDev;
  const out = execSync('adb shell getevent -lp', { encoding: 'utf8' });
  let cur = null;
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/add device \d+: (\S+)/);
    if (m) cur = m[1];
    else if (cur && line.includes('KEY_VOLUMEUP')) return (volDev = cur);
  }
  throw new Error('nessun dispositivo con i tasti del volume');
}

const B32 ='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function totp(secret, at = Date.now()) {
  let bits = '';
  for (const c of secret.replace(/=+$/, '').toUpperCase()) bits += B32.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const ctr = Buffer.alloc(8);
  ctr.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = createHmac('sha1', key).update(ctr).digest();
  const o = h[h.length - 1] & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
const secrets = new Map();
// Dopo pg_terminate_backend le connessioni chiuse restano nel pool di PostgREST: la prima chiamata dell'app fallirebbe
// con 57P01. Qui si chiama PostgREST finché risponde senza 57P01, così l'app trova connessioni nuove (con il nuovo app.now).
async function warmRest() {
  const st = status();
  for (let i = 0; i < 20; i++) {
    const r = await fetch(`${st.API_URL}/rest/v1/rpc/app_now`, {
      method: 'POST',
      headers: { apikey: st.ANON_KEY, authorization: `Bearer ${st.ANON_KEY}`, 'content-type': 'application/json' },
      body: '{}',
    }).catch(() => null);
    const text = r ? await r.text() : '';
    if (r && !text.includes('57P01')) return;
  }
}

async function auth(path, token, body) {
  const st = status();
  const r = await fetch(`${st.API_URL}/auth/v1/${path}`, {
    method: 'POST',
    headers: { apikey: st.ANON_KEY, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
}

const routes = {
  'GET /totp': async (q) => {
    const name = (q.get('name') ?? '').replace(/[^\w ]/g, '');
    if (!secrets.has(name)) {
      const email = psql(`select email from profiles where legal_name = '${name}'`);
      const s = await auth('token?grant_type=password', null, { email, password: process.env.SEED_PASSWORD });
      psql(`delete from auth.mfa_factors where user_id = ${uid(name)}`);
      const f = await auth('factors', s.access_token, { factor_type: 'totp', friendly_name: 'maestro' });
      const ch = await auth(`factors/${f.id}/challenge`, s.access_token);
      await auth(`factors/${f.id}/verify`, s.access_token, { challenge_id: ch.id, code: totp(f.totp.secret) });
      secrets.set(name, f.totp.secret);
    }
    return { code: totp(secrets.get(name)) };
  },
  'POST /reset': () => {
    execSync('node scripts/db-fast-reset.mjs', { cwd: ROOT, stdio: 'pipe' }); // veloce dopo il primo reset completo
    secrets.clear(); // il reset cancella i fattori MFA
    return { ok: true };
  },
  'POST /now': async (q) => {
    const at = setPhoneClock(q.get('at') ?? '2026-11-26 07:40');
    psql(`alter database postgres set app.test_mode = 'on'`);
    psql(`alter database postgres set app.now = '${at.toISOString()}'`);
    psql(`select pg_terminate_backend(pid) from pg_stat_activity where usename = 'authenticator'`);
    await warmRest();
    return { ok: true, at: at.toISOString() };
  },
  'GET /place': (q) => {
    const project = (q.get('project') ?? '').replace(/[^\w -]/g, '');
    const m = Number(q.get('m') ?? 0);
    const [lat, lng] = psql(`select lat || ',' || lng from projects where code_name = '${project}'`).split(',').map(Number);
    const pos = { lat: lat + m / 111_320, lng };
    // GPS dell'emulatore (adb emu geo fix: longitudine, poi latitudine). Non è un mock provider: Android non la segna
    // come simulata, che per R-22 varrebbe fuori zona. Senza emulatore (prove a mano) restano solo le coordinate.
    try {
      const out = execSync(`adb emu geo fix ${pos.lng} ${pos.lat}`, { encoding: 'utf8' });
      console.log(`[place] geo fix ${pos.lat},${pos.lng}: ${out.trim() || 'ok'}`);
    } catch (e) {
      // niente adb (prove a mano)
      console.log(`[place] geo fix non riuscito: ${String(e).slice(0, 200)}`);
    }
    return pos;
  },
  'POST /screen': async (q) => {
    if (q.get('on') === '1') {
      execSync('adb shell input keyevent KEYCODE_WAKEUP', { stdio: 'ignore' });
      execSync('adb shell wm dismiss-keyguard', { stdio: 'ignore' });
    } else {
      execSync('adb shell input keyevent KEYCODE_SLEEP', { stdio: 'ignore' });
      await new Promise((r) => setTimeout(r, 1500)); // il modulo sos-volume si accorge dello schermo spento
    }
    return { ok: true };
  },
  'POST /volume': async (q) => {
    // A schermo spento `input keyevent` non arriva (nessuna finestra in primo piano): si scrive sul dispositivo dei
    // tasti come farebbe il tasto vero (sendevent, serve adb root, fatto da android-e2e.sh).
    // keys=up,up,down,down: una chiamata sola, così le pressioni stanno nei 3 s di D-74.
    const keys = (q.get('keys') ?? 'up').split(',').slice(0, 10);
    // wait=ms prima delle pressioni (per esempio i 10 s di pausa dopo un invio o un annullamento, D-74)
    await new Promise((r) => setTimeout(r, Math.min(Number(q.get('wait') ?? 0), 15_000)));
    const dev = volumeDevice();
    for (const k of keys) {
      const code = k === 'down' ? 114 : 115; // KEY_VOLUMEDOWN, KEY_VOLUMEUP
      execSync(`adb shell "sendevent ${dev} 1 ${code} 1; sendevent ${dev} 0 0 0; sendevent ${dev} 1 ${code} 0; sendevent ${dev} 0 0 0"`, { stdio: 'ignore' });
      await new Promise((r) => setTimeout(r, 300));
    }
    return { ok: true, dev };
  },
  'POST /fixture': (q) => {
    const f = FIXTURES[q.get('name') ?? ''];
    if (!f) throw new Error('fixture sconosciuta');
    for (const s of f) psql(s);
    return { ok: true };
  },
};

export function startControl(port = 8788) {
  const srv = createServer(async (req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    const fn = routes[`${req.method} ${u.pathname}`];
    try {
      const out = fn ? await fn(u.searchParams) : null;
      res.writeHead(fn ? 200 : 404, { 'content-type': 'application/json' }).end(JSON.stringify(out ?? { error: 'not found' }));
    } catch (e) {
      res.writeHead(500, { 'content-type': 'application/json' }).end(JSON.stringify({ error: String(e) }));
    }
  });
  srv.listen(port, '127.0.0.1');
  return srv;
}

/** Variabili per `maestro test -e`: email del seed, password, indirizzo del server di controllo. */
export function maestroEnv() {
  const env = { SEED_PASSWORD: process.env.SEED_PASSWORD ?? '', CTL: 'http://127.0.0.1:8788', APP_ID: process.env.APP_ID ?? 'it.k9pro.ephorax' };
  for (const [k, n] of Object.entries({ MARCO: 'Marco Polo', GIULIA: 'Giulia Bianchi', LUCA: 'Luca Testa', DAVIDE: 'Davide Ricci', MASSIMILIANO: 'Massimiliano', SARA: 'Sara Marini' }))
    env[`EMAIL_${k}`] = psql(`select email from profiles where legal_name = '${n}'`);
  return env;
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('scripts/e2e-control.mjs')) {
  startControl();
  console.log('controllo e2e su :8788');
}
