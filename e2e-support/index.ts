// Aiuti comuni ai test Playwright del pannello (apps/admin/e2e) e della PWA (apps/mobile/e2e/pwa).
// Girano in CI con lo stack Supabase locale (supabase start + seed + db:seed-passwords).
// - Testi: solo quelli di it.json (t() fallisce se il testo non c'è).
// - "Adesso" del seed: gio 26/11/2026 07:40 a Roma, sia nel database (app.now, test_mode) sia nel browser (page.clock).
// - Admin: il pannello e la sezione admin chiedono aal2; il segreto TOTP di prova si crea qui via API e si tiene in memoria.
import { execSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import { psql } from '../scripts/psql.mjs';

export { TID } from '../packages/shared/src/testids';

// i progetti Playwright sono ESM ("type": "module"): niente __dirname
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ---------- testi ----------
let IT: string[] | null = null;
const flat = (o: unknown): string[] =>
  typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(flat) : [];
/** Il testo come appare all'utente. Fallisce se non è in it.json (regola: testi solo da i18n). */
export function t(text: string, vars: Record<string, string | number> = {}): string {
  IT ??= flat(JSON.parse(readFileSync(resolve(ROOT, 'packages/shared/i18n/it.json'), 'utf8')));
  const template = text.replace(/\{\{?(\w+)\}?\}/g, '{{$1}}');
  const filled = Object.entries(vars).reduce(
    (s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)).replaceAll(`{${k}}`, String(v)),
    text,
  );
  // vale anche il testo già compilato ("Max diventerà un cane del pool…") contro il modello di it.json ("{{cane}} diventerà…")
  const asRegex = (s: string) =>
    new RegExp(
      `^${s
        .split(/\{\{?\w+\}?\}/)
        .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('.+?')}$`,
      's',
    );
  const found = IT.some(
    (s) =>
      s === text ||
      s === template ||
      s.replace(/\{\{?\w+\}?\}/g, '\u0000') === template.replace(/\{\{\w+\}\}/g, '\u0000') ||
      asRegex(s).test(filled),
  );
  if (!found) throw new Error(`testo non in it.json: "${text}"`);
  return filled;
}

// ---------- stack locale ----------
let st: Record<string, string> | null = null;
export function stack(): Record<string, string> {
  st ??= JSON.parse(execSync('pnpm exec supabase status -o json', { cwd: ROOT, encoding: 'utf8' })) as Record<
    string,
    string
  >;
  return st;
}
const dbUrl = () => stack().DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

/** SQL come superuser; ritorna le righe. */
export function sql<T = Record<string, unknown>>(query: string): T[] {
  const out = psql(
    dbUrl(),
    ['-At', '-v', 'ON_ERROR_STOP=1', '-c', `select coalesce(json_agg(t), '[]') from (${query}) t`],
    { encoding: 'utf8' },
  );
  return JSON.parse(out.trim() || '[]') as T[];
}
export function exec(cmd: string): void {
  psql(dbUrl(), ['-At', '-v', 'ON_ERROR_STOP=1', '-c', cmd], { encoding: 'utf8' });
}
/** Torna al seed pulito (supabase db reset + password). Lento: una volta per file. */
export function resetDb(): void {
  // ripristino veloce ai dati del seed (scripts/db-fast-reset.mjs): reset completo solo la prima volta o se cambiano
  // migrazioni e seed; poi meno di un secondo invece di più di un minuto
  execSync('node scripts/db-fast-reset.mjs', { cwd: ROOT, stdio: 'pipe' });
  // il reset cancella i fattori MFA: i segreti TOTP in memoria non valgono più
  totpSecrets.clear();
}
/**
 * Il seed lascia vuoto audit_log (i test DB contano le righe delle RPC). Per i test che leggono il Registro (T-26)
 * ricostruisce le righe che le RPC avrebbero scritto per i dati del seed: servizi aperti e chiusi, entrate, richieste di fine.
 */
export function seedAuditHistory(): void {
  exec(`
    insert into audit_log (at, actor_id, action, entity, entity_id, after)
    select s.service_opened_at, coalesce((select a.profile_id from shift_assignments a where a.shift_id = s.id and a.is_team_leader), s.created_by),
           'service.opened', 'shifts', s.id::text, jsonb_build_object('shift_id', s.id, 'at', s.service_opened_at)
    from shifts s where s.service_opened_at is not null;
    insert into audit_log (at, actor_id, action, entity, entity_id, after)
    select s.service_closed_at, s.service_closed_by, 'service.closed', 'shifts', s.id::text, jsonb_build_object('shift_id', s.id)
    from shifts s where s.service_closed_at is not null;
    insert into audit_log (at, actor_id, action, entity, entity_id, after)
    select e.clock_in_at, e.profile_id, 'punch.in', 'time_entries', e.id::text,
           jsonb_build_object('shift_id', e.shift_id, 'name', p.full_name, 'at', e.clock_in_at, 'out_of_zone', e.out_of_zone,
                              'offline', false, 'corrected', false, 'clock_skew_flag', false)
    from time_entries e join profiles p on p.id = e.profile_id;
    insert into audit_log (at, actor_id, action, entity, entity_id, after)
    select e.end_requested_at, e.profile_id, 'end.requested', 'time_entries', e.id::text,
           jsonb_build_object('shift_id', e.shift_id, 'name', p.full_name, 'at', e.end_requested_at)
    from time_entries e join profiles p on p.id = e.profile_id where e.end_requested_at is not null;
  `);
}
export const uid = (name: string) =>
  sql<{ id: string }>(`select id from profiles where legal_name = '${name.replace(/'/g, "''")}'`)[0]!.id;
export const shiftId = (project: string, isoDay: string) =>
  sql<{ id: string }>(
    `select s.id from shifts s join projects p on p.id = s.project_id where p.code_name = '${project}' and (s.starts_at at time zone 'Europe/Rome')::date = '${isoDay}' and s.deleted_at is null order by s.starts_at limit 1`,
  )[0]!.id;
export const emailOf = (name: string) =>
  sql<{ email: string }>(`select email from profiles where legal_name = '${name.replace(/'/g, "''")}'`)[0]!.email;

// ---------- orologio ----------
/** "Adesso" in ora di Roma, 'YYYY-MM-DD HH:MM'. Default: gio 26/11/2026 07:40 del mockup. */
export const SEED_NOW = '2026-11-26 07:40';
const romeToDate = (local: string) => {
  // novembre e dicembre: Europe/Rome = UTC+1
  const [d, hm] = local.split(' ');
  return new Date(`${d}T${hm}:00+01:00`);
};
/** Attende che PostgREST risponda di nuovo dopo la chiusura delle connessioni (risponde 503 mentre si ricollega). */
async function restReady(): Promise<void> {
  const until = Date.now() + 30_000;
  while (Date.now() < until) {
    try {
      const r = await fetch(`${stack().API_URL}/rest/v1/settings?select=key&limit=1`, {
        headers: { apikey: stack().ANON_KEY! },
      });
      if (r.status !== 503) return;
    } catch {
      // stack non raggiungibile per un attimo: si riprova
    }
    await new Promise((ok) => setTimeout(ok, 250));
  }
}
/** Ferma l'orologio del database (app.now, test_mode) e quello della pagina. */
export async function setNow(local: string, ...pages: (Page | BrowserContext)[]): Promise<void> {
  const at = romeToDate(local);
  exec(`alter database postgres set app.test_mode = 'on'`);
  exec(`alter database postgres set app.now = '${at.toISOString()}'`);
  // le connessioni già aperte di PostgREST non vedono il nuovo default: si chiudono e PostgREST si ricollega
  exec(
    `select pg_terminate_backend(pid) from pg_stat_activity where usename = 'authenticator' and pid <> pg_backend_pid()`,
  );
  await restReady();
  for (const p of pages) {
    const page = 'clock' in p && 'goto' in p ? (p as Page) : null;
    if (page) await page.clock.setFixedTime(at);
    else for (const pg of (p as BrowserContext).pages()) await pg.clock.setFixedTime(at);
  }
}

// ---------- TOTP (RFC 6238) ----------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32decode(s: string): Buffer {
  let bits = '';
  for (const c of s.replace(/=+$/, '').toUpperCase()) bits += B32.indexOf(c).toString(2).padStart(5, '0');
  return Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
}
export function totp(secret: string, at = Date.now()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = createHmac('sha1', b32decode(secret)).update(counter).digest();
  const o = h[h.length - 1]! & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

// ---------- login ----------
export const PASSWORD = () => {
  const p = process.env.SEED_PASSWORD;
  if (!p) throw new Error('manca SEED_PASSWORD');
  return p;
};

async function authApi<T>(path: string, init: { method?: string; token?: string; body?: unknown }): Promise<T> {
  const r = await fetch(`${stack().API_URL}/auth/v1/${path}`, {
    method: init.method ?? 'POST',
    headers: {
      apikey: stack().ANON_KEY!,
      'content-type': 'application/json',
      ...(init.token ? { authorization: `Bearer ${init.token}` } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
  return (await r.json()) as T;
}

const totpSecrets = new Map<string, string>();
/** Segreto TOTP verificato dell'admin, creato via API se manca (stesso flusso di M-01b / A-01). */
export async function ensureTotp(name: string): Promise<string> {
  const have = totpSecrets.get(name);
  if (have) return have;
  const s = await authApi<{ access_token: string }>('token?grant_type=password', {
    body: { email: emailOf(name), password: PASSWORD() },
  });
  exec(`delete from auth.mfa_factors where user_id = '${uid(name)}'`);
  const f = await authApi<{ id: string; totp: { secret: string } }>('factors', {
    token: s.access_token,
    body: { factor_type: 'totp', friendly_name: 'e2e' },
  });
  const ch = await authApi<{ id: string }>(`factors/${f.id}/challenge`, { token: s.access_token });
  await authApi(`factors/${f.id}/verify`, {
    token: s.access_token,
    body: { challenge_id: ch.id, code: totp(f.totp.secret) },
  });
  totpSecrets.set(name, f.totp.secret);
  return f.totp.secret;
}

/** Login dalla schermata di accesso (M-01 o pannello), con il codice se `mfa`. */
export async function login(page: Page, name: string, opts: { mfa?: boolean; path?: string } = {}): Promise<void> {
  const secret = opts.mfa ? await ensureTotp(name) : null;
  await page.goto(opts.path ?? '/');
  await page.getByLabel(t('Email')).fill(emailOf(name));
  await page.getByLabel(t('Password')).fill(PASSWORD());
  await page.getByRole('button', { name: t('Accedi') }).click();
  if (secret) {
    // M-01b / A-01: il campo ha come etichetta il testo della schermata; si conferma con Invio (D-31)
    const code = page.getByLabel(t("Inserisci il codice a 6 cifre dell'app di autenticazione."));
    await code.fill(totp(secret));
    await page.keyboard.press('Enter');
    // attesa della verifica (aal2) prima che il test navighi: un goto a metà ricarica la pagina con la sessione aal1
    await code.waitFor({ state: 'detached' });
  }
}

/** Secondo telefono / seconda scheda: contesto separato con la stessa configurazione del progetto. */
export async function newPhone(browser: Browser, base: BrowserContext): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ ...((base as unknown as { _options?: object })._options ?? {}) });
  return { ctx, page: await ctx.newPage() };
}

/** Mette il telefono a `meters` metri a nord del punto di servizio del progetto (0 = sul punto). */
export async function moveTo(ctx: BrowserContext, project: string, meters = 0): Promise<void> {
  const p = sql<{ lat: number; lng: number }>(`select lat, lng from projects where code_name = '${project}'`)[0]!;
  await ctx.setGeolocation({ latitude: p.lat + meters / 111_320, longitude: p.lng, accuracy: 10 });
}

export const hasStack = () => existsSync(resolve(ROOT, 'supabase/config.jsonc'));
