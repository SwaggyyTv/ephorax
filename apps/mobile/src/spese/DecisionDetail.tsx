// M-26 Dettaglio nota spese (decisione) (08; R-75, R-76; D-17). "‹ Da approvare", righe con checkbox (tutte spuntate),
// categoria, importo, "{progetto} · {giorno} · anticipata per il VIP", miniatura → scontrino a tutto schermo (URL firmato,
// 07) oppure "Scontrino archiviato nel PDF di {mese}" (R-78). Card totali: Selezionate, Da rimborsare all'operatore, Da
// fatturare al VIP. Motivo (obbligatorio se rifiuti), Approva {n} spese / Rifiuta la nota (decide_expense_report).
// La propria nota in sola lettura con "Serve un altro admin per decidere". T-31, TC-395.
import { errorText, formatLocalDate, formatMoney } from '@ephorax/shared';
import { radius } from '@ephorax/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Modal, Platform, Pressable, View } from 'react-native';
import { useAuth } from '../auth';
import { monthName } from './data';
import { loadDecision, receiptUrl, selectedTotals, type DecideRow } from './decide';
import { supabase } from '../supabase';
import { useTheme } from '../theme';
import { Button, Card, Check, Field, Screen, T } from '../ui';

function Thumb({
  row,
  month,
  onOpen,
}: {
  row: DecideRow;
  month: string;
  onOpen(url: string | null, label: string): void;
}) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!row.receipt_deleted_at) void receiptUrl(row.receipt_path).then(setUrl);
  }, [row.receipt_path, row.receipt_deleted_at]);
  const label = t('spese.decide.receipt', { categoria: t(`expenseCategory.${row.category}`) });
  if (row.receipt_deleted_at)
    return (
      <T v="footnote" muted>
        {t('spese.decide.archived', { mese: monthName(month) })}
      </T>
    );
  return (
    <Pressable onPress={() => onOpen(url, label)}>
      <Image
        role="img"
        aria-label={label}
        source={url ? { uri: url } : undefined}
        style={{ width: 56, height: 56, borderRadius: radius.field, backgroundColor: c['surface-2'] }}
      />
    </Pressable>
  );
}

/** Corpo di M-26: schermata a sé (app/nota-spese.tsx) o colonna di destra su tablet (10 Tablet, senza "‹ Da approvare"). */
export function DecisionDetail({
  id,
  embedded = false,
  onDone,
}: {
  id: string;
  embedded?: boolean;
  onDone?: () => void;
}) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { profile } = useAuth();
  const q = useQuery({ queryKey: ['expense-decision', id], enabled: !!id, queryFn: () => loadDecision(id) });
  const [on, setOn] = useState<Set<string> | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [full, setFull] = useState<{ url: string | null; label: string } | null>(null);

  // sulla PWA Esc chiude lo scontrino a tutto schermo (il Modal di react-native-web non lo fa da solo)
  useEffect(() => {
    if (Platform.OS !== 'web' || !full) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFull(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [full]);

  const rows = q.data?.rows ?? [];
  const report = q.data?.report;
  // tutte spuntate di default (R-75)
  const sel = on ?? new Set(rows.map((r) => r.id));
  const tot = selectedTotals(rows, sel);
  const mine = report?.profile_id === profile?.id;
  const open = report?.status === 'sent' && !mine;

  async function decide(approve: boolean) {
    if (!report) return;
    setErr(null);
    if (!approve && !reason.trim()) return setErr(errorText('REASON_REQUIRED'));
    setBusy(true);
    const { error } = await supabase.rpc('decide_expense_report', {
      p_report_id: report.id,
      p_approve: approve,
      p_approved_expense_ids: approve ? [...sel] : null,
      p_reason: approve ? null : reason.trim(),
    });
    setBusy(false);
    void qc.invalidateQueries({ queryKey: ['approve-expenses'] });
    void qc.invalidateQueries({ queryKey: ['expense-decision', id] });
    if (error) return setErr(errorText(error.message));
    if (onDone) onDone();
    else router.back();
  }

  return (
    <Screen title={report ? t('spese.decide.card', { nome: report.name }) : undefined}>
      <View style={{ alignSelf: 'flex-start' }}>
        {embedded ? null : (
          <Button
            kind="link"
            label={t('spese.decide.back')}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/approva'))}
          />
        )}
      </View>
      {rows.length ? (
        <View role="list" style={{ backgroundColor: c.surface, borderRadius: radius.card, padding: 16, gap: 14 }}>
          {rows.map((r) => {
            const cat = t(`expenseCategory.${r.category}`);
            const meta = { progetto: r.project?.code_name ?? '', giorno: formatLocalDate(r.spent_on) };
            return (
              <View key={r.id} role="listitem" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                {open ? (
                  <Check
                    label={`${cat} ${formatMoney(r.amount_cents)}`}
                    hideLabel
                    checked={sel.has(r.id)}
                    onChange={(v) => {
                      const n = new Set(sel);
                      if (v) n.add(r.id);
                      else n.delete(r.id);
                      setOn(n);
                    }}
                  />
                ) : null}
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <T style={{ flex: 1 }}>{cat}</T>
                    <T v="headline">{formatMoney(r.amount_cents)}</T>
                  </View>
                  <T v="footnote" muted>
                    {t(r.vip_advance ? 'spese.decide.rowMetaVip' : 'spese.decide.rowMeta', meta)}
                  </T>
                </View>
                <Thumb row={r} month={report?.period_month ?? ''} onOpen={(url, label) => setFull({ url, label })} />
              </View>
            );
          })}
        </View>
      ) : null}

      <View style={{ backgroundColor: c.surface, borderRadius: radius.card, padding: 16, gap: 8 }}>
        {[
          [t('spese.decide.selected'), tot.selected],
          [t('spese.decide.reimburse'), tot.reimburse],
          [t('spese.decide.invoice'), tot.invoice],
        ].map(([k, v]) => (
          <View key={String(k)} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T muted>{k}</T>
            <T v="headline">{formatMoney(Number(v))}</T>
          </View>
        ))}
      </View>

      {open ? (
        <>
          <Field label={t('spese.decide.reason')} value={reason} onChangeText={setReason} maxLength={300} />
          <T v="footnote" muted>
            {t('spese.decide.hint')}
          </T>
          {err ? (
            <View role="alert">
              <T v="footnote" color={c.bad}>
                {err}
              </T>
            </View>
          ) : null}
          <Button
            label={t('spese.decide.approve', { n: sel.size })}
            disabled={busy || !sel.size}
            onPress={() => void decide(true)}
          />
          <Button kind="danger" label={t('spese.decide.reject')} disabled={busy} onPress={() => void decide(false)} />
        </>
      ) : mine && report?.status === 'sent' ? (
        <Card tone="warn">
          <T>{t('spese.decide.needOther')}</T>
        </Card>
      ) : null}

      <Modal visible={!!full} transparent animationType="fade" onRequestClose={() => setFull(null)}>
        <Pressable
          role="dialog"
          aria-label={full?.label}
          onPress={() => setFull(null)}
          style={{ flex: 1, backgroundColor: c.scrim, justifyContent: 'center', padding: 16 }}
        >
          {full ? (
            <Image
              role="img"
              aria-label={full.label}
              source={full.url ? { uri: full.url } : undefined}
              resizeMode="contain"
              style={{ width: '100%', height: '90%' }}
            />
          ) : null}
        </Pressable>
      </Modal>
    </Screen>
  );
}
