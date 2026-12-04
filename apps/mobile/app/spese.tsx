// M-13 Spese, nota spese del mese (08; R-70…R-74, D-68). Totale e stato, promemoria "Hai {n} spese di {mese} da inviare" con Invia ora, nota rifiutata con
// Correggi e reinvia (reopen_expense_report), righe con Elimina in bozza (delete_expense, poi il file), Invia nota →
// M-15 (send_expense_report, solo dall'ultimo giorno del mese), spese rifiutate dalla coda in "Non inviate", selettore
// del mese per i mesi passati in sola lettura. Il foglio Nuova spesa (M-14) è in src/spese/NewExpense.tsx. T-30.
import { errorText, formatLocalDate, formatMoney, formatRome, TID, totals } from '@ephorax/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';
import { useAuth } from '../src/auth';
import { useOffline } from '../src/offline/OfflineProvider';
import {
  addMonths,
  canSendOn,
  lastDay,
  loadExpenseContext,
  loadMonth,
  loadPending,
  monthName,
  monthOf,
  type Expense,
  type ReportStatus,
} from '../src/spese/data';
import { NewExpense } from '../src/spese/NewExpense';
import { supabase } from '../src/supabase';
import { useTheme } from '../src/theme';
import { Button, Card, Chip, Screen, Sheet, T } from '../src/ui';

const TONE: Record<ReportStatus, 'warn' | 'ok' | 'bad' | undefined> = {
  draft: 'warn',
  sent: undefined,
  approved: 'ok',
  rejected: 'bad',
};

export default function Spese() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const qc = useQueryClient();
  const off = useOffline();
  const { profile } = useAuth();
  const me = profile?.id ?? '';
  const now = new Date();
  const current = monthOf(now);
  const [month, setMonth] = useState(current);
  const [adding, setAdding] = useState(false);
  const [sending, setSending] = useState(false);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const q = useQuery({ queryKey: ['spese', me, month], enabled: !!me, queryFn: () => loadMonth(me, month) });
  // D-68 S1: niente solleciti né notifiche, solo questo promemoria dentro l'app
  const pending = useQuery({ queryKey: ['spese', 'pending', me], enabled: !!me, queryFn: () => loadPending(me, new Date()) });
  // caricato all'apertura della scheda, non del foglio: senza rete (12) i progetti recenti devono esserci già (TC-390)
  const ctx = useQuery({
    queryKey: ['spese', 'ctx', me],
    enabled: !!me,
    queryFn: () => loadExpenseContext(me, new Date()),
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['spese'] });

  const report = q.data?.report ?? null;
  const rows = q.data?.expenses ?? [];
  const status: ReportStatus = report?.status ?? 'draft';
  const editable = month === current && status === 'draft';
  const sendOk = canSendOn(month, now);
  const mese = monthName(month);
  const total = rows.reduce((s, r) => s + r.amount_cents, 0);
  const vipCents = rows.filter((r) => r.vip_advance).reduce((s, r) => s + r.amount_cents, 0);
  // R-76: dopo la decisione si contano solo le righe approvate
  const decided =
    status === 'approved'
      ? totals(rows.map((r) => ({ amountCents: r.amount_cents, status: r.status, vipAdvance: r.vip_advance })))
      : null;
  const failed = off.failed.filter((f) => f.rpc === 'add_expense');
  const queued = off.queued.filter((r) => r.rpc === 'add_expense').length;

  async function rpc(fn: string, args: Record<string, unknown>): Promise<boolean> {
    setBusy(true);
    setErr(null);
    const { data, error } = await supabase.rpc(fn, args);
    setBusy(false);
    refresh();
    if (error) setErr(errorText(error.message));
    else if (fn === 'delete_expense') {
      // 07: il file si cancella dopo la riga (la policy lo permette solo quando nessuna spesa lo usa più)
      const path = (data as { data?: { receipt_path?: string } } | null)?.data?.receipt_path;
      if (path)
        await supabase.storage
          .from('receipts')
          .remove([path])
          .catch(() => null);
    }
    return !error;
  }

  return (
    <Screen title={t('spese.title', { mese })}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Button
          kind="link"
          label={t('spese.prevMonth', { mese: monthName(addMonths(month, -1)) })}
          onPress={() => setMonth(addMonths(month, -1))}
        />
        {month < current ? (
          <Button
            kind="link"
            label={t('spese.nextMonth', { mese: monthName(addMonths(month, 1)) })}
            onPress={() => setMonth(addMonths(month, 1))}
          />
        ) : null}
      </View>

      <View testID={TID.reportTotal} style={{ backgroundColor: c.surface, borderRadius: 16, padding: 16, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <T v="large-title">{formatMoney(decided ? decided.reimburseCents + decided.invoiceCents : total)}</T>
          <Chip label={t(`spese.status.${status}`)} tone={TONE[status]} />
        </View>
        <T v="footnote" muted>
          {t('spese.summary', { n: rows.length, x: formatMoney(decided ? decided.invoiceCents : vipCents) })}
        </T>
      </View>

      {(pending.data ?? []).map((p) => (
        <Card key={p.month} tone="warn" testID={TID.expensePending}>
          <T>{t('spese.pending', { n: p.count, mese: monthName(p.month) })}</T>
          <View style={{ alignSelf: 'flex-start' }}>
            <Button
              kind="secondary"
              label={t('spese.sendNow')}
              onPress={() => {
                setMonth(p.month);
                setSending(true);
              }}
            />
          </View>
        </Card>
      ))}

      {status === 'rejected' && report ? (
        <Card tone="bad">
          <T v="headline" color={c.bad}>
            {t('spese.rejectedTitle')}
          </T>
          {report.rejection_reason ? <T>{report.rejection_reason}</T> : null}
          <Button
            label={t('spese.fixResend')}
            disabled={busy}
            onPress={() => void rpc('reopen_expense_report', { p_report_id: report.id })}
          />
        </Card>
      ) : null}
      {status === 'sent' && report?.sent_at ? (
        <T muted>{t('spese.sentText', { data: formatRome(new Date(report.sent_at), 'd MMMM') })}</T>
      ) : null}

      {editable ? (
        <>
          <Button kind="secondary" label={t('spese.add')} onPress={() => setAdding(true)} />
          <T v="footnote" muted>
            {t('spese.addHint')}
          </T>
        </>
      ) : null}

      {failed.length ? (
        <Card tone="bad">
          <T v="section" color={c.bad}>
            {t('spese.notSent')}
          </T>
          {failed.map((f) => {
            const at = typeof f.params.p_device_at === 'string' ? new Date(f.params.p_device_at) : now;
            return (
              <View key={f.client_op_id} style={{ gap: 2 }}>
                <T>{`${t(`expenseCategory.${String(f.params.p_category)}`)} · ${formatMoney(Number(f.params.p_amount_cents ?? 0))}`}</T>
                <T v="footnote" color={c.bad}>
                  {f.error_code === 'REPORT_LOCKED'
                    ? t('spese.late', { mese: monthName(monthOf(at)) })
                    : errorText(f.error_code)}
                </T>
              </View>
            );
          })}
          <View style={{ alignSelf: 'flex-start' }}>
            <Button kind="link" label={t('common.close')} onPress={() => void off.ack()} />
          </View>
        </Card>
      ) : null}
      {queued ? (
        <T v="footnote" muted>
          {t(Platform.OS === 'web' ? 'timbra.queuedPwa' : 'timbra.queued', { n: queued })}
        </T>
      ) : null}

      {rows.length ? (
        <View role="list" style={{ backgroundColor: c.surface, borderRadius: 16, padding: 16, gap: 14 }}>
          {rows.map((r) => (
            <View key={r.id} role="listitem" testID={TID.expenseRow(r.id)} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <T style={{ flex: 1 }}>{t(`expenseCategory.${r.category}`)}</T>
                <T v="headline">{formatMoney(r.amount_cents)}</T>
              </View>
              <T v="footnote" muted>
                {t('spese.rowMeta', { progetto: r.project?.code_name ?? '', giorno: formatLocalDate(r.spent_on) })}
              </T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                {r.status === 'approved' || r.status === 'rejected' ? (
                  <Chip label={t(`spese.status.${r.status}`)} tone={TONE[r.status]} />
                ) : null}
                {r.vip_advance ? (
                  <T v="footnote" color={c.warn}>
                    {t('spese.vip')}
                  </T>
                ) : null}
                {editable ? (
                  <Button kind="link" label={t('spese.delete')} disabled={busy} onPress={() => setDeleting(r)} />
                ) : null}
              </View>
            </View>
          ))}
        </View>
      ) : q.isSuccess ? (
        <T muted>{t('spese.empty')}</T>
      ) : null}

      {err ? (
        <View role="alert">
          <T v="footnote" color={c.bad}>
            {err}
          </T>
        </View>
      ) : null}

      {editable && report ? (
        <>
          <Button label={t('spese.send', { mese })} disabled={!sendOk || busy} onPress={() => setSending(true)} />
          {!sendOk ? (
            <T v="footnote" muted style={{ textAlign: 'center' }}>
              {t('spese.sendFrom', { giorno: formatRome(new Date(`${lastDay(month)}T12:00:00Z`), 'd MMMM') })}
            </T>
          ) : null}
        </>
      ) : null}

      <NewExpense
        visible={adding}
        onClose={() => setAdding(false)}
        me={me}
        monthLabel={mese}
        ctx={ctx.data}
        onDone={() => (setAdding(false), refresh())}
      />

      {/* M-15 Invia la nota */}
      <Sheet
        visible={sending}
        title={t('spese.sendSheet.title')}
        cancelLabel={t('common.cancel')}
        onClose={() => setSending(false)}
      >
        {[
          [t('spese.sendSheet.count'), String(rows.length)],
          [t('spese.sendSheet.total'), formatMoney(total)],
          [t('spese.sendSheet.vip'), formatMoney(vipCents)],
        ].map(([k, v]) => (
          <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T muted>{k}</T>
            <T v="headline">{v}</T>
          </View>
        ))}
        <T v="footnote" muted>
          {t('spese.sendSheet.warn')}
        </T>
        <Button
          label={t('spese.sendSheet.submit')}
          disabled={busy || !report}
          onPress={() =>
            void (
              report && rpc('send_expense_report', { p_report_id: report.id }).then((ok) => ok && setSending(false))
            )
          }
        />
      </Sheet>

      <Sheet
        visible={!!deleting}
        title={t('spese.delete')}
        cancelLabel={t('common.cancel')}
        onClose={() => setDeleting(null)}
      >
        <T>{t('spese.deleteConfirm', { importo: deleting ? formatMoney(deleting.amount_cents) : '' })}</T>
        <Button
          kind="danger"
          label={t('spese.delete')}
          disabled={busy}
          onPress={() =>
            void (deleting && rpc('delete_expense', { p_expense_id: deleting.id }).then(() => setDeleting(null)))
          }
        />
      </Sheet>
    </Screen>
  );
}
