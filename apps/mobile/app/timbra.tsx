// Scheda Timbra (M-05). T-06: timer della timbratura aperta (R-02, R-04, R-27); il resto arriva con T-16.
import { formatTimer, TID, workMinutes } from '@ephorax/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';
import { useAuth } from '../src/auth';
import { supabase } from '../src/supabase';
import { useTheme } from '../src/theme';
import { Screen, typeStyle } from '../src/ui';

type Open = { clock_in_at: string; breaks: { started_at: string; ended_at: string | null }[] };

export default function Timbra() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const { profile } = useAuth();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);
  const open = useQuery({
    queryKey: ['open-entry', profile?.id],
    enabled: !!profile,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('time_entries')
        .select('clock_in_at, breaks(started_at, ended_at)')
        .eq('profile_id', profile!.id)
        .is('clock_out_at', null)
        .maybeSingle();
      if (error) throw error;
      return data as Open | null;
    },
  });
  const e = open.data;
  const min = e
    ? workMinutes(
        { clockInAt: new Date(e.clock_in_at), clockOutAt: null },
        e.breaks.map((b) => ({ startedAt: new Date(b.started_at), endedAt: b.ended_at ? new Date(b.ended_at) : null })),
        now,
      )
    : null;
  return (
    <Screen title={t('tabs.timbra')}>
      {min != null ? (
        <Text testID={TID.timer} style={[typeStyle('timer'), { color: c.ink, fontVariant: ['tabular-nums'] }]}>
          {formatTimer(min)}
        </Text>
      ) : null}
    </Screen>
  );
}
