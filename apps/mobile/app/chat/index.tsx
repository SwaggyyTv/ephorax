// M-16 Chat, elenco (08): card con nome del canale, chip "Solo lettura" per Annunci, ultimo messaggio "Giulia: ...",
// ora, pallino se non letto. Si aggiorna con Realtime sui nuovi messaggi. T-32, TC-409.
import { formatTime } from '@ephorax/shared';
import { radius } from '@ephorax/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useAuth } from '../../src/auth';
import { chatKey, authorName, loadChannels, loadNames, namesKey } from '../../src/chat/data';
import { supabase } from '../../src/supabase';
import { useTheme } from '../../src/theme';
import { Chip, Screen, T } from '../../src/ui';

export default function ChatList() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { profile } = useAuth();
  const me = profile?.id ?? '';
  const q = useQuery({ queryKey: chatKey, enabled: !!me, queryFn: () => loadChannels(me) });
  const names = useQuery({ queryKey: namesKey, enabled: !!me, queryFn: loadNames, staleTime: 5 * 60_000 });

  // pallini e ultimo messaggio aggiornati al ritorno dal canale e a ogni messaggio nuovo
  useFocusEffect(
    useCallback(() => {
      void qc.invalidateQueries({ queryKey: chatKey });
    }, [qc]),
  );
  useEffect(() => {
    if (!me) return;
    const ch = supabase
      .channel('chat-list')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_messages' },
        () => void qc.invalidateQueries({ queryKey: chatKey }),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [me, qc]);

  return (
    <Screen title={t('tabs.chat')}>
      {(q.data ?? []).map((ch) => (
        <Pressable
          key={ch.id}
          role="link"
          onPress={() => router.push(`/chat/${ch.id}`)}
          style={{ backgroundColor: c.surface, borderRadius: radius.card, padding: 16, gap: 4 }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T v="headline" style={{ flex: 1 }}>
              {ch.name}
            </T>
            {ch.read_only ? <Chip label={t('chat.readOnly')} /> : null}
            {ch.last ? (
              <T v="footnote" color={c.muted}>
                {formatTime(new Date(ch.last.created_at))}
              </T>
            ) : null}
            {ch.unread ? (
              <View
                aria-label={t('chat.unread')}
                style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.link }}
              />
            ) : null}
          </View>
          <T v="footnote" color={c.muted}>
            {ch.last
              ? t('chat.last', { author: authorName(names.data?.[ch.last.author_id]), text: ch.last.body })
              : t('chat.empty')}
          </T>
        </Pressable>
      ))}
    </Screen>
  );
}
