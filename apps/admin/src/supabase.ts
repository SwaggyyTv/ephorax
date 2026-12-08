// Client Supabase del pannello (02: sito statico, ogni pagina legge dal browser con la sessione dell'admin).
// Creato al primo uso nel browser: nel build statico le variabili possono mancare e non c'è sessione.
import { NO_AUTH_LINK, parseAuthLink, type AuthLink } from '@ephorax/shared';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;
let link: AuthLink = NO_AUTH_LINK;

export function supabase(): SupabaseClient {
  // D-77: il link dell'email (invito o reset) si legge prima che supabase-js tolga il frammento dall'indirizzo
  if (!client && typeof window !== 'undefined') link = parseAuthLink(window.location.hash, window.location.search);
  client ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '', {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return client;
}

/** D-77: arrivati da un link di invito o di reset. */
export function authLink(): AuthLink {
  supabase();
  return link;
}
