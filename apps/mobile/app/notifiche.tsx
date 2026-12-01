// M-21 Notifiche (08): ultime 100, non lette in grassetto, tocco → deep link e segna letta, Segna tutte come lette.
// Si apre dalla campanella di M-02. Titolo e testo come la push (11, notificationContent). T-24, TC-371.
import { formatRome } from '@ephorax/shared';
import { radius } from '@ephorax/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { inboxContent, inboxKey, loadInbox, markRead, type Notif } from '../src/notifiche/data';
import { useTheme } from '../src/theme';
import { Button, Screen, T, typeStyle } from '../src/ui';

export default function Notifiche() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: inboxKey, queryFn: loadInbox });
  const list = q.data ?? [];

  async function open(n: Notif) {
    const { path } = inboxContent(n);
    if (!n.read_at) await markRead([n.id]).catch(() => undefined);
    void qc.invalidateQueries({ queryKey: inboxKey });
    if (path) router.push(path as Href);
  }
  async function all() {
    await markRead(null).catch(() => undefined);
    void qc.invalidateQueries({ queryKey: inboxKey });
  }

  return (
    <Screen title={t('inbox.title')}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Button kind="link" label={t('inbox.back')} onPress={() => router.replace('/turni')} />
        <Button
          kind="link"
          label={t('inbox.markAll')}
          disabled={!list.some((n) => !n.read_at)}
          onPress={() => void all()}
        />
      </View>
      {q.isSuccess && !list.length ? <T muted>{t('inbox.empty')}</T> : null}
      <View role="list" style={{ backgroundColor: c.surface, borderRadius: radius.card, overflow: 'hidden' }}>
        {list.map((n, i) => {
          const x = inboxContent(n);
          const unread = !n.read_at;
          return (
            <Pressable
              key={n.id}
              role="listitem"
              onPress={() => void open(n)}
              style={{ padding: 14, gap: 2, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}
            >
              {/* il primo testo porta il grassetto delle non lette (TC-371) */}
              <Text style={[typeStyle('body'), { color: c.ink, fontWeight: unread ? '700' : '400' }]}>{x.title}</Text>
              <Text
                style={[typeStyle('footnote'), { color: unread ? c.ink : c.muted, fontWeight: unread ? '600' : '400' }]}
              >
                {x.body}
              </Text>
              <T v="footnote" muted>
                {formatRome(new Date(n.created_at), 'd MMM HH:mm')}
              </T>
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}
