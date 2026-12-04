// M-19 Chiedi ferie (08): Dal, Al, Nota, Invia richiesta (request_leave, R-50); elenco delle mie richieste con stato e
// Annulla se in attesa (cancel_leave); sotto le approvate "Per annullarle chiedi al coordinatore." (D-16, R-52); quelle
// annullate da un admin con chip "Annullate" e il motivo. Le richieste annullate da me non si mostrano. T-20, TC-351.
import { errorText } from '@ephorax/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useAuth } from '../src/auth';
import { isoFromInput } from '../src/dates';
import { dm, loadMyLeaves, type Leave } from '../src/ferie/data';
import { useTheme } from '../src/theme';
import { supabase } from '../src/supabase';
import { Block, Button, Chip, Field, Screen, T, Toast } from '../src/ui';

const TONE: Record<Leave['status'], 'warn' | 'ok' | 'bad' | undefined> = {
  pending: 'warn',
  approved: 'ok',
  rejected: 'bad',
  cancelled: undefined,
};

export default function Ferie() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { profile } = useAuth();
  const me = profile?.id ?? '';
  const key = ['leaves', me];
  const q = useQuery({ queryKey: key, enabled: !!me, queryFn: () => loadMyLeaves(me) });
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  async function rpc(fn: string, args: Record<string, unknown>): Promise<boolean> {
    setBusy(true);
    setErr(null);
    const { error } = await supabase.rpc(fn, args);
    setBusy(false);
    void qc.invalidateQueries({ queryKey: key });
    if (error) setErr(errorText(error.message));
    return !error;
  }
  async function send() {
    // D-54: Dal e Al si scrivono GG-MM-AA (24-12-26); alla RPC vanno come data ISO
    const start = isoFromInput(from);
    const end = isoFromInput(to);
    if (!start || !end) return setErr(errorText('VALIDATION'));
    if (await rpc('request_leave', { p_start: start, p_end: end, p_note: note || null })) {
      setFrom('');
      setTo('');
      setNote('');
      setToast(t('leave.sent'));
    }
  }

  // annullate da me: tolte dall'elenco; annullate da un admin: restano con il motivo
  const list = (q.data ?? []).filter((l) => !(l.status === 'cancelled' && l.cancelled_by === me));
  const hasApproved = list.some((l) => l.status === 'approved');
  return (
    <Screen title={t('leave.title')}>
      <View style={{ alignSelf: 'flex-start' }}>
        <Button kind="link" label={t('leave.back')} onPress={() => router.replace('/altro')} />
      </View>
      <Field
        label={t('leave.from')}
        placeholder={`${t('leave.from')} (${t('leave.dateHint')})`}
        value={from}
        onChangeText={setFrom}
        inputMode="numeric"
        maxLength={10}
      />
      <Field
        label={t('leave.to')}
        placeholder={`${t('leave.to')} (${t('leave.dateHint')})`}
        value={to}
        onChangeText={setTo}
        inputMode="numeric"
        maxLength={10}
      />
      <Field label={t('leave.note')} value={note} onChangeText={setNote} maxLength={300} />
      <Button label={t('leave.send')} disabled={busy || !from || !to} onPress={() => void send()} />
      <T v="footnote" muted>
        {t('leave.hint')}
      </T>
      {err ? (
        <View role="alert">
          <T v="footnote" color={c.bad}>
            {err}
          </T>
        </View>
      ) : null}
      <Block title={t('leave.mine')}>
        {list.length ? (
          <View role="list" style={{ gap: 10 }}>
            {list.map((l) => (
              <View key={l.id} role="listitem" style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <T style={{ flex: 1 }}>{t('leave.period', { dal: dm(l.start_date), al: dm(l.end_date) })}</T>
                  <Chip label={t(`leave.st.${l.status}`)} tone={TONE[l.status]} />
                </View>
                {l.note ? (
                  <T v="footnote" muted>
                    {l.note}
                  </T>
                ) : null}
                {l.status === 'cancelled' && l.cancel_reason ? (
                  <T v="footnote" muted>
                    {l.cancel_reason}
                  </T>
                ) : null}
                {l.status === 'pending' ? (
                  <View style={{ alignSelf: 'flex-start' }}>
                    <Button
                      kind="link"
                      label={t('leave.cancel')}
                      disabled={busy}
                      onPress={() => void rpc('cancel_leave', { p_leave_id: l.id })}
                    />
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        ) : (
          <T v="footnote" muted>
            {t('leave.none')}
          </T>
        )}
        {hasApproved ? (
          <T v="footnote" muted>
            {t('leave.askCoordinator')}
          </T>
        ) : null}
      </Block>
      <Toast text={toast} onHide={() => setToast(null)} />
    </Screen>
  );
}
