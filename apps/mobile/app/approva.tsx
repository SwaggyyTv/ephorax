// M-25 Approva (08): titolo "Da approvare"; card ferie "Ferie · {nome}" con date, nota, "Ha {n} turni in quei giorni" e
// Approva / Rifiuta (decide_leave, R-51; mai le proprie, D-17). Card note inviate "Nota spese · {nome}" con totale,
// "{mese} · {n} spese · inviata {data}" e "Apri e decidi ›" → M-26 (app/nota-spese.tsx); card "Nota non inviata · {nome}"
// con "{n} spese in bozza" e Sollecita invio (nudge_expense_report, R-77). Vuoto: card verde "Tutto approvato".
// T-20, TC-351; T-31, TC-395.
import { errorText, formatMoney } from '@ephorax/shared';
import { radius } from '@ephorax/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useAuth } from '../src/auth';
import { dm, loadPendingLeaves } from '../src/ferie/data';
import { monthName } from '../src/spese/data';
import { loadExpenseQueue, sentDay } from '../src/spese/decide';
import { supabase } from '../src/supabase';
import { useTheme } from '../src/theme';
import { DecisionDetail } from '../src/spese/DecisionDetail';
import { Button, Card, Screen, T, Toast } from '../src/ui';
import { Split, useTablet } from '../src/ui/Split';

export default function Approva() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const qc = useQueryClient();
  const { profile } = useAuth();
  const router = useRouter();
  const me = profile?.id ?? '';
  const q = useQuery({ queryKey: ['approve-leaves'], queryFn: loadPendingLeaves });
  const ex = useQuery({
    queryKey: ['approve-expenses', me],
    enabled: !!me,
    queryFn: () => loadExpenseQueue(me, new Date()),
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  async function nudge(id: string) {
    setBusy(id);
    setErr(null);
    const { error } = await supabase.rpc('nudge_expense_report', { p_report_id: id, p_all: false });
    setBusy(null);
    if (error) setErr(errorText(error.message));
    else setToast(t('spese.decide.nudgedOne'));
    void qc.invalidateQueries({ queryKey: ['approve-expenses'] });
  }

  async function decide(id: string, approve: boolean) {
    setBusy(id);
    setErr(null);
    const { error } = await supabase.rpc('decide_leave', { p_leave_id: id, p_approve: approve });
    if (error) setErr(errorText(error.message));
    setBusy(null);
    void qc.invalidateQueries({ queryKey: ['approve-leaves'] });
  }

  const leaves = q.data ?? [];
  const sent = ex.data?.sent ?? [];
  const drafts = ex.data?.drafts ?? [];
  const empty = q.isSuccess && ex.isSuccess && !leaves.length && !sent.length && !drafts.length;
  // 10 Tablet: il dettaglio della nota si apre a destra della lista
  const tablet = useTablet();
  const [open, setOpen] = useState<string | null>(null);
  const list = (
    <Screen title={t('leave.approveTitle')}>
      {leaves.map((l) => {
        const name = l.profile?.full_name ?? '';
        return (
          <View
            key={l.id}
            role="article"
            aria-label={t('leave.card', { nome: name })}
            style={{ backgroundColor: c.surface, borderRadius: radius.card, padding: 16, gap: 6 }}
          >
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
                  <Button
                    kind="secondary"
                    label={t('leave.reject')}
                    disabled={busy === l.id}
                    onPress={() => void decide(l.id, false)}
                  />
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
      {sent.map((r) => (
        <View
          key={r.id}
          role="article"
          aria-label={t('spese.decide.card', { nome: r.name })}
          style={{ backgroundColor: c.surface, borderRadius: radius.card, padding: 16, gap: 6 }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <T v="headline" style={{ flex: 1 }}>
              {t('spese.decide.card', { nome: r.name })}
            </T>
            <T v="headline">{formatMoney(r.total)}</T>
          </View>
          <T v="footnote" muted>
            {t('spese.decide.cardMeta', { mese: monthName(r.period_month), n: r.count, data: sentDay(r.sent_at) })}
          </T>
          <View style={{ alignSelf: 'flex-start' }}>
            <Button
              kind="link"
              label={t('spese.decide.open')}
              onPress={() => (tablet ? setOpen(r.id) : router.push(`/nota-spese?id=${r.id}`))}
            />
          </View>
        </View>
      ))}
      {drafts.map((r) => (
        <View
          key={r.id}
          role="article"
          aria-label={t('spese.decide.notSent', { nome: r.name })}
          style={{ backgroundColor: c.surface, borderRadius: radius.card, padding: 16, gap: 6 }}
        >
          <T v="headline">{t('spese.decide.notSent', { nome: r.name })}</T>
          <T v="footnote" muted>
            {t('spese.decide.draftCount', { n: r.count })}
          </T>
          <View style={{ alignSelf: 'flex-start' }}>
            <Button
              kind="secondary"
              label={t('spese.decide.nudge')}
              disabled={busy === r.id}
              onPress={() => void nudge(r.id)}
            />
          </View>
        </View>
      ))}
      {empty ? (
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
      <Toast text={toast} onHide={() => setToast(null)} />
    </Screen>
  );
  return tablet ? (
    <Split
      list={list}
      detail={
        open ? (
          <DecisionDetail
            key={open}
            id={open}
            embedded
            onDone={() => {
              setOpen(null);
              void qc.invalidateQueries({ queryKey: ['approve-expenses'] });
            }}
          />
        ) : null
      }
    />
  ) : (
    list
  );
}
