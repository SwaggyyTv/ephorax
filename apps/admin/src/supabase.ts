// Client Supabase del pannello (02: sito statico, ogni pagina legge dal browser con la sessione dell'admin).
// Creato al primo uso nel browser: nel build statico le variabili possono mancare e non c'è sessione.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  client ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '', {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return client;
}
