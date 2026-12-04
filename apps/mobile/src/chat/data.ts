// Dati della chat (08 M-16, M-17; 04 Canali chat). I canali visibili li filtra la RLS con is_channel_member (D-19);
// i nomi degli autori da profile_directory (03: nomi di tutti, niente altro). T-32.
import { supabase } from '../supabase';

export interface Channel {
  id: string;
  kind: 'announcements' | 'k9' | 'project';
  name: string;
  read_only: boolean;
}
export interface Message {
  id: string;
  channel_id: string;
  author_id: string;
  body: string;
  created_at: string;
}
export interface ChannelRow extends Channel {
  last: Message | null;
  unread: boolean;
}

const ORDER: Record<Channel['kind'], number> = { announcements: 0, k9: 1, project: 2 };

export const chatKey = ['chat', 'channels'] as const;
export const channelKey = (id: string) => ['chat', 'channel', id] as const;
export const namesKey = ['chat', 'names'] as const;

/** Nomi per id (profile_directory). */
export async function loadNames(): Promise<Record<string, string>> {
  const { data, error } = await supabase.rpc('profile_directory');
  if (error) throw error;
  return Object.fromEntries(((data ?? []) as { id: string; full_name: string }[]).map((p) => [p.id, p.full_name]));
}
/** Autore nella chat: il nome mostrato intero (D-64.2, "Rossi M." o il nome in codice). */
export const authorName = (shown: string | undefined) => shown ?? '';

/** M-16: canali con l'ultimo messaggio e il pallino "non letto". */
export async function loadChannels(me: string): Promise<ChannelRow[]> {
  const [ch, mem] = await Promise.all([
    supabase.from('chat_channels').select('id, kind, name, read_only'),
    supabase.from('chat_members').select('channel_id, last_read_at'),
  ]);
  if (ch.error) throw ch.error;
  const read = new Map(
    ((mem.data ?? []) as { channel_id: string; last_read_at: string | null }[]).map((m) => [
      m.channel_id,
      m.last_read_at,
    ]),
  );
  const list = (ch.data ?? []) as Channel[];
  const rows = await Promise.all(
    list.map(async (c) => {
      const { data } = await supabase
        .from('chat_messages')
        .select('id, channel_id, author_id, body, created_at')
        .eq('channel_id', c.id)
        .order('created_at', { ascending: false })
        .limit(1);
      const last = ((data ?? []) as Message[])[0] ?? null;
      const lr = read.get(c.id);
      const unread = !!last && last.author_id !== me && (!lr || new Date(last.created_at) > new Date(lr));
      return { ...c, last, unread };
    }),
  );
  return rows.sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.name.localeCompare(b.name, 'it'));
}

/** M-17: il canale e gli ultimi 200 messaggi, dal più vecchio. */
export async function loadChannel(id: string): Promise<{ channel: Channel | null; messages: Message[] }> {
  const [ch, msg] = await Promise.all([
    supabase.from('chat_channels').select('id, kind, name, read_only').eq('id', id).maybeSingle(),
    supabase
      .from('chat_messages')
      .select('id, channel_id, author_id, body, created_at')
      .eq('channel_id', id)
      .order('created_at', { ascending: false })
      .limit(200),
  ]);
  if (ch.error) throw ch.error;
  if (msg.error) throw msg.error;
  return { channel: (ch.data as Channel | null) ?? null, messages: ((msg.data ?? []) as Message[]).reverse() };
}
