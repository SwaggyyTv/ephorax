// Scheda Servizio del TL (08 M-09): titolo con progetto, card "Servizio non ancora aperto", card per ogni richiesta di
// fine turno con Conferma / Non ancora (R-30: confirm_end, deny_end), aggiornata in tempo reale. Numeri, fuori zona,
// team e Termina servizio con T-19. T-18, TC-335, TC-336.
import { errorText, formatDuration, formatRome, TID } from '@ephorax/shared';
import { radius } from '@ephorax/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useAuth } from '../src/auth';
import { useCurrent } from '../src/current';
import { loadService } from '../src/servizio/data';
import { supabase } from '../src/supabase';
import { useTheme } from '../src/theme';
import { Button, Card, Screen, T } from '../src/ui';

export default function Servizio() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const qc = useQueryClient();
  const { profile } = useAuth();
  const cur = useCurrent(profile?.id);
  const shiftId = cur.data?.currentShiftId ?? null;
  const key = ['servizio', shiftId];
  const q = useQuery({ queryKey: key, enabled: !!shiftId, queryFn: () => loadService(shiftId!) });
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // M-09: aggiornamento in tempo reale (time_entries del turno, stato del servizio)
  useEffect(() => {
    if (!shiftId) return;
    const refresh = () => void qc.invalidateQueries({ queryKey: ['servizio', shiftId] });
    const ch = supabase
      .channel(`servizio-${shiftId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'time_entries', filter: `shift_id=eq.${shiftId}` },
        refresh,
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'shifts', filter: `id=eq.${shiftId}` },
        refresh,
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [shiftId, qc]);

  async function decide(rpc: 'confirm_end' | 'deny_end', entryId: string) {
    setBusy(entryId);
    setErr(null);
    const { error } = await supabase.rpc(rpc, { p_time_entry_id: entryId });
    if (error) setErr(errorText(error.message));
    setBusy(null);
    void qc.invalidateQueries({ queryKey: ['servizio', shiftId] });
  }

  const d = q.data;
  return (
    <Screen title={t('tabs.servizio')}>
      {d ? (
        <T v="section" muted>
          {t('servizio.subtitle', { project: d.project })}
        </T>
      ) : null}
      {d?.status === 'not_open' ? (
        <Card tone="warn">
          <T color={c.warn}>{t('servizio.notOpen')}</T>
        </Card>
      ) : null}
      {d?.requests.map((r) => (
        <View
          key={r.entryId}
          testID={TID.endRequestCard(r.name)}
          style={{ backgroundColor: c.surface, borderRadius: radius.card, padding: 16, gap: 8 }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.ink }} />
            <T v="headline">{t('servizio.endRequest', { nome: r.name })}</T>
          </View>
          <T v="footnote" muted>
            {t('servizio.endRequestDetail', {
              ora: formatRome(new Date(r.requestedAt), 'HH:mm'),
              h: formatDuration(r.workedMin),
            })}
          </T>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Button
                label={t('servizio.confirm')}
                disabled={busy === r.entryId}
                onPress={() => void decide('confirm_end', r.entryId)}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                kind="secondary"
                label={t('servizio.notYet')}
                disabled={busy === r.entryId}
                onPress={() => void decide('deny_end', r.entryId)}
              />
            </View>
          </View>
        </View>
      ))}
      {err ? (
        <View role="alert">
          <T v="footnote" color={c.bad}>
            {err}
          </T>
        </View>
      ) : null}
    </Screen>
  );
}
