// M-25 Approva (08): titolo "Da approvare"; card ferie "Ferie · {nome}" con date, nota, "Ha {n} turni in quei giorni" e
// Approva / Rifiuta (decide_leave, R-51; mai le proprie, D-17). Le card delle note spese arrivano con il loro ticket.
// Vuoto: card verde "Tutto approvato". T-20, TC-351.
import { errorText } from '@ephorax/shared';
import { radius } from '@ephorax/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useAuth } from '../src/auth';
import { dm, loadPendingLeaves } from '../src/ferie/data';
import { supabase } from '../src/supabase';
import { useTheme } from '../src/theme';
import { Button, Card, Screen, T } from '../src/ui';

export default function Approva() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const qc = useQueryClient();
  const { profile } = useAuth();
  const q = useQuery({ queryKey: ['approve-leaves'], queryFn: loadPendingLeaves });
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function decide(id: string, approve: boolean) {
    setBusy(id);
    setErr(null);
    const { error } = await supabase.rpc('decide_leave', { p_leave_id: id, p_approve: approve });
    if (error) setErr(errorText(error.message));
    setBusy(null);
    void qc.invalidateQueries({ queryKey: ['approve-leaves'] });
  }

  const leaves = q.data ?? [];
  return (
    <Screen title={t('leave.approveTitle')}>
      {leaves.map((l) => {
        const name = l.profile?.full_name ?? '';
        return (
          <View key={l.id} role="article" aria-label={t('leave.card', { nome: name })} style={{ backgroundColor: c.surface, borderRadius: radius.card, padding: 16, gap: 6 }}>
            <T v="headline">{t('leave.card', { nome: name })}</T>
            <T>{t('leave.period', { dal: dm(l.start_date), al: dm(l.end_date) })}</T>
            {l.note ? (
              <T v="footnote" muted>
                {l.note}
              </T>
            ) : null}
            {l.shifts > 0 ? (
              <T v="footnote" color={c.warn}>
                {t('leave.shifts', { n: l.shifts })}
              </T>
            ) : null}
            {/* D-17: le proprie le decide un altro admin (il server risponde SELF_DECISION) */}
            {l.profile_id !== profile?.id ? (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Button label={t('leave.approve')} disabled={busy === l.id} onPress={() => void decide(l.id, true)} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button kind="secondary" label={t('leave.reject')} disabled={busy === l.id} onPress={() => void decide(l.id, false)} />
                </View>
              </View>
            ) : (
              <T v="footnote" muted>
                {t('admin.ferie.needOther')}
              </T>
            )}
          </View>
        );
      })}
      {q.isSuccess && !leaves.length ? (
        <Card tone="ok">
          <T color={c.ok}>{t('leave.allDone')}</T>
        </Card>
      ) : null}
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
