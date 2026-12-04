// Aiuti dei test delle Edge Functions (Deno). Girano in CI con lo stack locale (supabase start) e
// `supabase functions serve --env-file supabase/functions/.env.test` (scritto da scripts/edge-env-test.mjs).
// Utenti: per nome dal seed. Il JWT di prova si firma con il JWT secret dello stack locale, con l'aal voluto
// (aal1 / aal2): così si prova la regola "admin solo con aal2" senza un'app TOTP.

export const ROOT = new URL('../../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

function readEnvFile(path: string): Record<string, string> {
  try {
    return Object.fromEntries(
      Deno.readTextFileSync(path)
        .split('\n')
        .filter((l) => l.includes('=') && !l.startsWith('#'))
        .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
    );
  } catch {
    return {};
  }
}

let status: Record<string, string> | null = null;
function stack(): Record<string, string> {
  if (status) return status;
  const out = new Deno.Command('pnpm', { args: ['exec', 'supabase', 'status', '-o', 'json'], cwd: ROOT, stdout: 'piped', stderr: 'piped' }).outputSync();
  if (!out.success) throw new Error('stack Supabase locale non attivo (supabase start)');
  status = JSON.parse(new TextDecoder().decode(out.stdout)) as Record<string, string>;
  return status;
}

export const FN_ENV = readEnvFile(`${ROOT}supabase/functions/.env.test`);
export const api = () => stack().API_URL ?? 'http://127.0.0.1:54321';
export const anonKey = () => stack().ANON_KEY ?? '';
export const serviceKey = () => stack().SERVICE_ROLE_KEY ?? '';
export const dbUrl = () => stack().DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
export const mailpit = () => (stack().INBUCKET_URL ?? stack().MAILPIT_URL ?? 'http://127.0.0.1:54324').replace(/\/$/, '');

/** Esegue SQL come superuser sul database locale e ritorna le righe in JSON. */
export function sql<T = Record<string, unknown>>(query: string): T[] {
  // CTE e non sottoquery: così vale anche per insert/update ... returning. Alias _r: con "t" una colonna di nome t
  // (nowIso) prendeva il posto della riga
  const wrapped = `with _r as (${query}) select coalesce(json_agg(_r), '[]') from _r`;
  const out = new Deno.Command('psql', { args: [dbUrl(), '-At', '-v', 'ON_ERROR_STOP=1', '-c', wrapped], stdout: 'piped', stderr: 'piped' }).outputSync();
  if (!out.success) throw new Error(new TextDecoder().decode(out.stderr));
  return JSON.parse(new TextDecoder().decode(out.stdout).trim() || '[]') as T[];
}
/** Comando SQL senza risultato (insert, update). */
export function exec(cmd: string): void {
  const out = new Deno.Command('psql', { args: [dbUrl(), '-At', '-v', 'ON_ERROR_STOP=1', '-c', cmd], stdout: 'piped', stderr: 'piped' }).outputSync();
  if (!out.success) throw new Error(new TextDecoder().decode(out.stderr));
}

export const uid = (name: string) => sql<{ id: string }>(`select id from profiles where legal_name = '${name.replace(/'/g, "''")}'`)[0]!.id;

const b64u = (b: Uint8Array | string) =>
  btoa(typeof b === 'string' ? b : String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** JWT HS256 per l'utente del seed, con l'aal richiesto. */
export async function jwtFor(name: string, aal: 'aal1' | 'aal2' = 'aal1'): Promise<string> {
  const secret = stack().JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET non disponibile da supabase status');
  const now = Math.floor(Date.now() / 1000);
  const sub = uid(name);
  const head = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64u(
    JSON.stringify({ sub, role: 'authenticated', aud: 'authenticated', aal, amr: [{ method: aal === 'aal2' ? 'totp' : 'password', timestamp: now }], iat: now, exp: now + 600, session_id: crypto.randomUUID() }),
  );
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${head}.${body}`)));
  return `${head}.${body}.${b64u(sig)}`;
}

/** POST a una Edge Function. `jwt` = token utente; `secret` = header del webhook (D-29). */
export function callFn(name: string, body: unknown, opts: { jwt?: string; secret?: string | null } = {}): Promise<Response> {
  const headers: Record<string, string> = { 'content-type': 'application/json', apikey: anonKey() };
  if (opts.jwt) headers.authorization = `Bearer ${opts.jwt}`;
  if (opts.secret) headers['x-webhook-secret'] = opts.secret;
  return fetch(`${api()}/functions/v1/${name}`, { method: 'POST', headers, body: JSON.stringify(body) });
}

/** Codice d'errore di una risposta { ok: false, error } o { error: { code } }. */
export async function errorCode(res: Response): Promise<string | null> {
  const j = (await res.json().catch(() => ({}))) as { error?: string | { code?: string }; code?: string };
  return typeof j.error === 'string' ? j.error : (j.error?.code ?? j.code ?? null);
}

/** Servizio push finto (Expo e Web Push) in ascolto sull'host; le funzioni lo raggiungono via host.docker.internal. */
export function fakePushServer(port = Number(Deno.env.get('FAKE_PUSH_PORT') ?? 8787)) {
  const received: { path: string; headers: Headers; body: Uint8Array }[] = [];
  const respond: { status: (path: string, body: Uint8Array) => number } = { status: () => 201 };
  const server = Deno.serve({ port, hostname: '0.0.0.0', onListen: () => {} }, async (req) => {
    const body = new Uint8Array(await req.arrayBuffer());
    const path = new URL(req.url).pathname;
    received.push({ path, headers: req.headers, body });
    if (path === '/expo') {
      const msgs = JSON.parse(new TextDecoder().decode(body)) as { to: string }[];
      const data = (Array.isArray(msgs) ? msgs : [msgs]).map((m) =>
        m.to.includes('INVALID') ? { status: 'error', details: { error: 'DeviceNotRegistered' } } : { status: 'ok', id: crypto.randomUUID() },
      );
      return Response.json({ data });
    }
    return new Response(null, { status: respond.status(path, body) });
  });
  return { received, respond, url: (path: string) => `http://host.docker.internal:${port}${path}`, close: () => server.shutdown() };
}

/** Righe del registro con quell'azione dopo un istante. */
export const audits = (action: string, since: string) =>
  sql<{ actor_id: string; entity_id: string; after: Record<string, unknown> }>(`select actor_id, entity_id, after from audit_log where action = '${action}' and at >= '${since}'`);

export const nowIso = () => sql<{ t: string }>('select now()::text as t')[0]!.t;
