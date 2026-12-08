// D-69 S-9 (D-75): chiamata alla Edge Function sos-live con la sessione di chi è collegato (JWT). Mai l'API dell'SFU
// direttamente: il token di Cloudflare Realtime non arriva ai telefoni.
import { supabase } from '../supabase';
import type { Invoke } from './liveSignal';

export const liveInvoke: Invoke = async (body) => {
  const { data, error } = await supabase.functions.invoke('sos-live', { body });
  if (error) throw error;
  const r = data as { ok?: boolean; data?: Record<string, unknown> | null; error?: { code?: string } } | null;
  if (!r?.ok) throw new Error(r?.error?.code ?? 'INVALID_STATE');
  return r.data ?? null;
};
