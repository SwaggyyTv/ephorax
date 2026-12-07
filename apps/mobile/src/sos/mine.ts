// Ultimo SOS di chi è collegato (D-69 S-6, S-8): lo leggono la card SOS (stato, Chiudi l'SOS) e lo Shell (posizione dal
// vivo e servizio di S-7 finché è aperto). Stessa chiave: react-query fa una sola richiesta e il Realtime della card
// aggiorna entrambi.
import { supabase } from '../supabase';

export const mineKey = ['sos', 'mine'] as const;

export interface Mine {
  id: string;
  resolved_by: string | null;
  resolved_at: string | null;
  alerts: { profile_id: string; response: string | null; responded_at: string | null }[];
}

export async function loadMine(me: string): Promise<Mine | null> {
  const { data, error } = await supabase
    .from('sos_events')
    .select('id, resolved_by, resolved_at, alerts:sos_alerts(profile_id, response, responded_at)')
    .eq('profile_id', me)
    .order('created_at', { ascending: false })
    .limit(1);
  if (error) throw error;
  return ((data ?? []) as Mine[])[0] ?? null;
}

/** Ripiego se Realtime non arriva: si riguarda ogni 15 s finché l'ultimo SOS è aperto. */
export const mineRefetch = (data: Mine | null | undefined) => (data && !data.resolved_at ? 15_000 : false);
