// Campanella di M-02 (08): in alto a destra, pallino se ci sono notifiche non lette → M-21. T-24, TC-371.
import { TID } from '@ephorax/shared';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../theme';
import { inboxKey, loadInbox } from './data';

export function Bell() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const router = useRouter();
  const q = useQuery({ queryKey: inboxKey, queryFn: loadInbox });
  const unread = (q.data ?? []).filter((n) => !n.read_at).length;
  return (
    <Pressable
      testID={TID.bell}
      role="button"
      aria-label={unread ? t('inbox.bellUnread', { n: unread }) : t('inbox.bell')}
      onPress={() => router.push('/notifiche')}
      hitSlop={10}
      style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
    >
      <Svg width={24} height={24} viewBox="0 0 24 24" aria-hidden>
        <Path
          d="M12 3a6 6 0 0 0-6 6v3.5L4.5 15v1h15v-1L18 12.5V9a6 6 0 0 0-6-6Zm-2 15a2 2 0 0 0 4 0"
          fill="none"
          stroke={c.ink}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
      {unread ? (
        <View
          testID={TID.bellDot}
          style={{
            position: 'absolute',
            top: 5,
            right: 6,
            width: 9,
            height: 9,
            borderRadius: 5,
            backgroundColor: c.bad,
          }}
        />
      ) : null}
    </Pressable>
  );
}
