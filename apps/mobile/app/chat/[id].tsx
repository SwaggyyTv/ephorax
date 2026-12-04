// M-17 Canale (08): "‹ Chat" + nome; bolle (le mie a destra nere con testo bianco, le altre grigie a sinistra, nome e
// ora sopra in piccolo); "Scrivi un messaggio" + Invia. Annunci per chi non è admin: "Solo gli admin scrivono negli
// annunci." Offline: campo disabilitato "Sei offline". Messaggi nuovi con Realtime; mark_channel_read con p_seen
// all'apertura e ogni 30 s, così non arrivano push di questo canale (07; 11). Deep link chat/{channel_id}. T-32, TC-409.
import { errorText, formatTime } from '@ephorax/shared';
import { radius } from '@ephorax/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';
import { useAuth } from '../../src/auth';
import { channelKey, authorName, loadChannel, loadNames, namesKey, type Message } from '../../src/chat/data';
import { useOffline } from '../../src/offline/OfflineProvider';
import { supabase } from '../../src/supabase';
import { useTheme } from '../../src/theme';
import { Button, Screen, T, typeStyle } from '../../src/ui';

export default function ChatChannel() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { c } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { profile } = useAuth();
  const { online } = useOffline();
  const me = profile?.id ?? '';
  const q = useQuery({ queryKey: channelKey(id), enabled: !!id && !!me, queryFn: () => loadChannel(id) });
  const names = useQuery({ queryKey: namesKey, enabled: !!me, queryFn: loadNames, staleTime: 5 * 60_000 });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Realtime: i messaggi nuovi del canale si aggiungono senza ricaricare
  useEffect(() => {
    if (!id || !me) return;
    const ch = supabase
      .channel(`chat-${id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `channel_id=eq.${id}` },
        (p) => {
          const m = p.new as Message;
          qc.setQueryData(channelKey(id), (old: Awaited<ReturnType<typeof loadChannel>> | undefined) =>
            old && !old.messages.some((x) => x.id === m.id) ? { ...old, messages: [...old.messages, m] } : old,
          );
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [id, me, qc]);

  // letto e "canale aperto" (niente push) all'apertura, ogni 30 s e a ogni messaggio
  const count = q.data?.messages.length ?? 0;
  useEffect(() => {
    if (!id || !me || !online) return;
    const mark = () => void supabase.rpc('mark_channel_read', { p_channel_id: id, p_seen: true });
    mark();
    const timer = setInterval(mark, 30_000);
    return () => clearInterval(timer);
  }, [id, me, online, count]);

  const channel = q.data?.channel ?? null;
  const canWrite = !!channel && (!channel.read_only || profile?.system_role === 'admin');

  async function send() {
    const body = text.trim();
    if (!body || !online) return;
    setBusy(true);
    setErr(null);
    const { data, error } = await supabase
      .from('chat_messages')
      .insert({ channel_id: id, author_id: me, body })
      .select('id, channel_id, author_id, body, created_at')
      .single();
    setBusy(false);
    if (error) return setErr(errorText(error.message));
    setText('');
    const m = data as Message;
    qc.setQueryData(channelKey(id), (old: Awaited<ReturnType<typeof loadChannel>> | undefined) =>
      old && !old.messages.some((x) => x.id === m.id) ? { ...old, messages: [...old.messages, m] } : old,
    );
  }

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Button
          kind="link"
          label={t('chat.back')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/chat'))}
        />
        {channel ? (
          <T v="headline" style={{ flex: 1 }}>
            {channel.name}
          </T>
        ) : null}
      </View>
      {q.isSuccess && !channel ? <T muted>{t('chat.notFound')}</T> : null}
      {q.isSuccess && channel && !count ? <T muted>{t('chat.empty')}</T> : null}
      {(q.data?.messages ?? []).map((m) => {
        const mine = m.author_id === me;
        return (
          <View key={m.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%', gap: 2 }}>
            <T v="footnote" color={c.muted} style={{ textAlign: mine ? 'right' : 'left' }}>
              {`${mine ? '' : `${authorName(names.data?.[m.author_id])} · `}${formatTime(new Date(m.created_at))}`}
            </T>
            <View
              style={{
                backgroundColor: mine ? c.ink : c['surface-2'],
                borderRadius: radius.card,
                paddingHorizontal: 14,
                paddingVertical: 10,
              }}
            >
              <T color={mine ? c['on-ink'] : c.ink}>{m.body}</T>
            </View>
          </View>
        );
      })}
      {err ? (
        <T v="footnote" color={c.bad}>
          {err}
        </T>
      ) : null}
      {channel && !canWrite ? (
        <T v="footnote" muted>
          {t('chat.adminOnly')}
        </T>
      ) : null}
      {canWrite ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TextInput
            aria-label={online ? t('chat.placeholder') : t('chat.offline')}
            aria-disabled={!online}
            placeholder={online ? t('chat.placeholder') : t('chat.offline')}
            placeholderTextColor={c.muted}
            editable={online}
            value={text}
            onChangeText={setText}
            onSubmitEditing={() => void send()}
            maxLength={2000}
            style={[
              typeStyle('body'),
              {
                flex: 1,
                height: 50,
                borderRadius: radius.field,
                backgroundColor: c['surface-2'],
                color: c.ink,
                paddingHorizontal: 14,
              },
            ]}
          />
          <Button label={t('chat.send')} disabled={!online || busy || !text.trim()} onPress={() => void send()} />
        </View>
      ) : null}
    </Screen>
  );
}
