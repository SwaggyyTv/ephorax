// Aiuti comuni delle Edge Functions chiamate dal pannello (07: "HTTP POST dal pannello (admin, aal2)"; 15 Accesso).
// Il JWT lo verifica già il gateway delle funzioni (verify_jwt): qui si leggono i claim e si controlla nel database,
// con la service role, che chi chiama sia un admin attivo con MFA (aal2). Errori come le RPC: codici di 07.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.119.2';

export type ErrorCode = 'NOT_AUTHENTICATED' | 'FORBIDDEN' | 'NOT_FOUND' | 'VALIDATION' | 'LAST_ADMIN' | 'INVALID_STATE';

const STATUS: Record<ErrorCode, number> = {
  NOT_AUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION: 400,
  LAST_ADMIN: 409,
  INVALID_STATE: 409,
};

export class AppError extends Error {
  constructor(
    public code: ErrorCode,
    public detail?: unknown,
  ) {
    super(code);
  }
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
  'access-control-allow-methods': 'POST, OPTIONS',
};

export const ok = (data: unknown = null) =>
  new Response(JSON.stringify({ ok: true, data }), { status: 200, headers: { ...CORS, 'content-type': 'application/json' } });

export const fail = (code: ErrorCode, detail?: unknown) =>
  new Response(JSON.stringify({ ok: false, error: { code, ...(detail === undefined ? {} : { detail }) } }), {
    status: STATUS[code],
    headers: { ...CORS, 'content-type': 'application/json' },
  });

/** Client con la service role (solo dentro le Edge Functions). */
export function serviceClient(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function claims(req: Request): { sub?: string; aal?: string } {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const part = token.split('.')[1];
  if (!part) return {};
  try {
    return JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
  } catch {
    return {};
  }
}

/** Admin attivo con aal2 (15: il pannello rifiuta sessioni senza MFA; is_admin() richiede aal2). */
export async function requireAdmin(req: Request, db: SupabaseClient): Promise<string> {
  const c = claims(req);
  if (!c.sub) throw new AppError('NOT_AUTHENTICATED');
  if (c.aal !== 'aal2') throw new AppError('FORBIDDEN');
  const { data } = await db.from('profiles').select('system_role, active').eq('id', c.sub).maybeSingle();
  if (!data || data.system_role !== 'admin' || !data.active) throw new AppError('FORBIDDEN');
  return c.sub;
}

/** Riga del registro (05 Registro). */
export async function audit(
  db: SupabaseClient,
  row: { actor_id: string; action: string; entity: string; entity_id: string; before?: unknown; after?: unknown },
) {
  const { error } = await db.from('audit_log').insert(row);
  if (error) throw error;
}

/** Errori di Postgres sollevati con un codice di 07 (es. LAST_ADMIN dal trigger guard_profile_update). */
export function pgCode(error: { message?: string } | null): ErrorCode | null {
  const m = error?.message ?? '';
  return (['LAST_ADMIN', 'FORBIDDEN', 'VALIDATION', 'NOT_FOUND', 'INVALID_STATE'] as ErrorCode[]).find((c) => m === c) ?? null;
}

/** Gestore comune: OPTIONS, solo POST, corpo JSON, errori in forma { ok: false, error: { code } }. */
export function handle(fn: (req: Request, body: Record<string, unknown>) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (req.method !== 'POST') return fail('VALIDATION', { method: req.method });
    try {
      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      return await fn(req, body);
    } catch (e) {
      if (e instanceof AppError) return fail(e.code, e.detail);
      console.error(e);
      return new Response(JSON.stringify({ ok: false, error: { code: 'INTERNAL' } }), {
        status: 500,
        headers: { ...CORS, 'content-type': 'application/json' },
      });
    }
  };
}

/**
 * D-77: indirizzo di ritorno dei link di invito e di reset. Operatori alla PWA, admin al pannello (09); ?link= fa aprire
 * "Scegli la password" e dice di che tipo era il link se è scaduto.
 */
export function linkRedirect(role: string, kind: 'invite' | 'recovery'): string | undefined {
  const url = role === 'admin' ? Deno.env.get('NEXT_PUBLIC_ADMIN_URL') : Deno.env.get('NEXT_PUBLIC_APP_URL');
  return url ? `${url.replace(/\/+$/, '')}/?link=${kind}` : undefined;
}
