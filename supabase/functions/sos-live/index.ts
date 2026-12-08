// sos-live (07; D-69 S-9, D-75). Logica in handler.ts (provata con un SFU finto in _tests/t33-sos-live.test.ts).
// Le RPC partono con il JWT di chi chiama (anon key + Authorization): valgono auth.uid() e is_admin() con aal2.
// Variabili: CF_REALTIME_APP_ID, CF_REALTIME_TOKEN (solo qui, `supabase secrets set`), PUSH_WEBHOOK_SECRET per la
// chiamata del database alla chiusura dell'SOS.
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import { AppError, handle } from '../_shared/admin.ts';
import { fromDatabase } from '../_shared/secret.ts';
import { sfuFromEnv } from '../_shared/sfu.ts';
import { rpcError, sosLive, type Rpc } from './handler.ts';

Deno.serve(
  handle(async (req, body) => {
    const db = fromDatabase(req);
    const auth = req.headers.get('authorization') ?? '';
    const rpc: Rpc = async (fn, args) => {
      if (!/^Bearer\s+\S+/i.test(auth)) throw new AppError('NOT_AUTHENTICATED');
      const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { authorization: auth } },
      });
      const { data, error } = await client.rpc(fn, args);
      if (error) throw rpcError(error.message);
      return ((data as { data?: Record<string, unknown> | null } | null)?.data ?? null) as Record<
        string,
        unknown
      > | null;
    };
    return sosLive(body, { rpc, sfu: sfuFromEnv(), fromDatabase: db });
  }),
);
