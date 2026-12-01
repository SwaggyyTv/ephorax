// Notifiche in app (08 M-21; 11): ultime 100 del profilo (RLS: solo le proprie), non lette per la campanella di M-02,
// segna lette con mark_notifications_read (07). T-24, TC-371.
import { notificationContent } from '@ephorax/shared';
import { supabase } from '../supabase';

export interface Notif {
  id: string;
  kind: string;
  payload: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
}

export const inboxKey = ['inbox'] as const;

export async function loadInbox(): Promise<Notif[]> {
  const { data, error } = await supabase
    .from('notifications')
    .select('id, kind, payload, read_at, created_at')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return data as Notif[];
}

export async function markRead(ids: string[] | null): Promise<void> {
  const { error } = await supabase.rpc(
    'mark_notifications_read',
    ids ? { p_ids: ids, p_all: false } : { p_ids: null, p_all: true },
  );
  if (error) throw new Error(error.message);
}

/** Titolo, testo e percorso nell'app (/turni/{id}…) della notifica: gli stessi della push (11). */
export function inboxContent(n: Notif): { title: string; body: string; path: string | null } {
  const c = notificationContent(n.kind, n.payload, 'android');
  return { title: c.title, body: c.body, path: c.url ? `/${c.url.replace(/^ephorax:\/\//, '')}` : null };
}
