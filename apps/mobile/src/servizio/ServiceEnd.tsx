// Fine servizio del TL e report (08 M-07 TL, M-08, M-10, M-11; R-31, R-32, R-34, R-35) e correzione dell'arrivo (M-12,
// R-36). Usato dalla scheda Servizio (Termina servizio) e da Timbra (Fine turno del TL, Report del turno). T-19.
import { errorText, formatDuration, formatMoney, formatRome, romeToUtc, shiftDay, TID } from '@ephorax/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { newOpId } from '../ids';
import { supabase } from '../supabase';
import { useTheme } from '../theme';
import { Block, Button, Check, Field, Select, Sheet, T } from '../ui';
import { loadService, serviceKey, type OzCase } from './data';

const hm = (iso: string | Date) => formatRome(new Date(iso), 'HH:mm');

type Step = 'how' | 'close' | 'alone' | 'report' | null;

interface Summary {
  first_in: string | null;
  last_out: string | null;
  people: { profile_id: string; name: string; in: string; out: string | null; worked_min: number; break_min: number }[];
  team_worked_min: number;
  expenses_cents: number | null;
  expenses: { category: string; amount_cents: number; name: string }[] | null;
  notes: string | null;
}
interface Mine {
  worked_min: number;
  break_min: number;
  expenses: { category: string; amount_cents: number }[];
  expenses_cents: number;
}

async function rpcData<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return (data as { data: T }).data;
}

/** Controller dei fogli di fine servizio. `start` apre M-10 (altri in servizio) o M-07 (TL solo); `report` apre M-08. */
export function useServiceEnd(shiftId: string | null, me: string, onToast: (text: string) => void) {
  const [step, setStep] = useState<Step>(null);
  const ui = shiftId ? (
    <ServiceEndSheets shiftId={shiftId} me={me} step={step} setStep={setStep} onToast={onToast} />
  ) : null;
  return {
    ui,
    start: (othersInService: number) => setStep(othersInService > 0 ? 'how' : 'alone'),
    report: () => setStep('report'),
  };
}

function ServiceEndSheets({
  shiftId,
  me,
  step,
  setStep,
  onToast,
}: {
  shiftId: string;
  me: string;
  step: Step;
  setStep(s: Step): void;
  onToast(t: string): void;
}) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const qc = useQueryClient();
  const svc = useQuery({
    queryKey: serviceKey(shiftId),
    queryFn: () => loadService(shiftId, me),
    enabled: step === 'how' || step === 'close',
  });
  const d = svc.data;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [to, setTo] = useState('');
  const [keep, setKeep] = useState<Set<string>>(new Set());

  const others = (d?.team ?? []).filter((m) => m.entryId && !m.clockOutAt && m.profileId !== me);
  const candidates = others.filter((m) => !m.endRequestedAt);
  useEffect(() => {
    if (step === 'how') setTo(candidates[0]?.profileId ?? '');
    if (step === 'close') setKeep(new Set());
    setErr(null);
    // si reimposta all'apertura del foglio
  }, [step, d?.shiftId]);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: serviceKey(shiftId) });
    void qc.invalidateQueries({ queryKey: ['timbra', me] });
    void qc.invalidateQueries({ queryKey: ['current', me] });
  };
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setErr(null);
    try {
      await fn();
    } catch (x) {
      setErr(errorText(x instanceof Error ? x.message : 'INTERNAL'));
    } finally {
      setBusy(false);
      refresh();
    }
  }

  const transfer = () =>
    run(async () => {
      await rpcData('transfer_team_leader', { p_shift_id: shiftId, p_to_profile: to });
      onToast(t('servizio.transferred', { nome: others.find((m) => m.profileId === to)?.name ?? '' }));
      setStep('report');
    });
  const closeFor = () =>
    run(async () => {
      const ids = others.filter((m) => !keep.has(m.profileId)).map((m) => m.entryId!);
      const r = await rpcData<{ closed_count: number }>('close_service', {
        p_shift_id: shiftId,
        p_time_entry_ids: ids,
      });
      onToast(t('servizio.closed', { n: r.closed_count }));
      setStep('report');
    });
  const closeAlone = () =>
    run(async () => {
      const now = new Date().toISOString();
      await rpcData('request_end', {
        p_client_op_id: newOpId(),
        p_shift_id: shiftId,
        p_device_at: now,
        p_device_now: now,
        p_offline: false,
      });
      setStep('report');
    });

  const project = d?.project ?? '';
  const nClose = 1 + others.filter((m) => !keep.has(m.profileId)).length;
  const errBox = err ? (
    <View role="alert">
      <T v="footnote" color={c.bad}>
        {err}
      </T>
    </View>
  ) : null;

  return (
    <>
      {/* un solo foglio per M-10, M-11 e M-07: chiudere un Modal e aprirne un altro nello stesso istante, sul web, lascia
          il secondo senza stili (D-53) */}
      <Sheet
        visible={step === 'how' || step === 'close' || step === 'alone'}
        title={
          step === 'how'
            ? t('servizio.howTitle')
            : step === 'close'
              ? t('servizio.closeTitle')
              : t('timbra.endSheet.tlTitle')
        }
        cancelLabel={t('common.cancel')}
        onClose={() => setStep(null)}
      >
        {step === 'how' ? (
          <>
            <T>{t('servizio.howText', { progetto: project, n: others.length })}</T>
            {candidates.length ? (
              <Block title={t('servizio.transferTitle')}>
                <T v="footnote" muted>
                  {t('servizio.transferText')}
                </T>
                <Select
                  testID={TID.tlSelect}
                  label={t('servizio.transferNew')}
                  value={to}
                  options={candidates.map((m) => ({ value: m.profileId, label: m.name }))}
                  onChange={setTo}
                />
                <Button label={t('servizio.transferGo')} disabled={busy || !to} onPress={() => void transfer()} />
              </Block>
            ) : null}
            <Block title={t('servizio.closeAllTitle')}>
              <T v="footnote" muted>
                {t('servizio.closeAllText')}
              </T>
              <Button
                kind="secondary"
                label={t('servizio.closeAll')}
                disabled={busy}
                onPress={() => setStep('close')}
              />
            </Block>
          </>
        ) : null}

        {/* M-11 Chiudi turno */}
        {step === 'close' ? (
          <>
            <T>{t('servizio.closeText', { progetto: project, ora: hm(new Date()) })}</T>
            <Check label={t('servizio.you')} checked disabled onChange={() => undefined} />
            {others.map((m) => (
              <View key={m.profileId}>
                <Check
                  label={m.name}
                  checked={!keep.has(m.profileId)}
                  onChange={(v) =>
                    setKeep((k) => {
                      const n = new Set(k);
                      if (v) n.delete(m.profileId);
                      else n.add(m.profileId);
                      return n;
                    })
                  }
                />
                <T v="footnote" muted>
                  {m.endRequestedAt
                    ? t('servizio.closeRowReq', { ora: hm(m.endRequestedAt) })
                    : t('servizio.closeRow', { ora: hm(m.clockInAt!), h: formatDuration(m.workedMin) })}
                </T>
              </View>
            ))}
            {keep.size ? (
              <T v="footnote" color={c.warn}>
                {t('servizio.closeHint')}
              </T>
            ) : null}
            <Button label={t('servizio.closeGo', { n: nClose })} disabled={busy} onPress={() => void closeFor()} />
          </>
        ) : null}

        {/* M-07 TL rimasto solo */}
        {step === 'alone' ? (
          <>
            <T>{t('timbra.endSheet.tlText')}</T>
            <Button label={t('timbra.endSheet.tlConfirm')} disabled={busy} onPress={() => void closeAlone()} />
          </>
        ) : null}
        {errBox}
      </Sheet>

      {step === 'report' ? (
        <ReportSheet shiftId={shiftId} me={me} onClose={() => setStep(null)} onToast={onToast} />
      ) : null}
    </>
  );
}

/** M-08 Report: Report del servizio (se il report è mio o sono TL/admin, R-34) e Il mio report (R-35). */
function ReportSheet({
  shiftId,
  me,
  onClose,
  onToast,
}: {
  shiftId: string;
  me: string;
  onClose(): void;
  onToast(t: string): void;
}) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const q = useQuery({
    queryKey: ['report', shiftId, me],
    queryFn: async () => {
      const [mine, owner, project] = await Promise.all([
        rpcData<Mine>('my_shift_report', { p_shift_id: shiftId }),
        supabase.from('shifts').select('report_owner_id, project:projects(code_name)').eq('id', shiftId).single(),
        Promise.resolve(null),
      ]);
      void project;
      const row = owner.data as unknown as { report_owner_id: string | null; project: { code_name: string } } | null;
      // il report del servizio è di chi ha chiuso (report_owner_id)
      const summary =
        row?.report_owner_id === me
          ? await rpcData<Summary>('service_summary', { p_shift_id: shiftId }).catch(() => null)
          : null;
      return { mine, summary, project: row?.project.code_name ?? '' };
    },
  });
  const [notes, setNotes] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const d = q.data;
  const s = d?.summary ?? null;

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      if (s) {
        const { error } = await supabase.rpc('save_service_report', {
          p_shift_id: shiftId,
          p_notes: notes ?? s.notes ?? '',
        });
        if (error) throw new Error(error.message);
      }
      onToast(s ? t('report.savedService') : t('report.saved'));
      onClose();
    } catch (x) {
      setErr(errorText(x instanceof Error ? x.message : 'INTERNAL'));
    } finally {
      setBusy(false);
    }
  }

  const title = d
    ? s
      ? t('report.titleService', { progetto: d.project })
      : t('report.titleShift', { progetto: d.project })
    : '';
  return (
    <Sheet visible={!!d} title={title} onClose={onClose}>
      {s ? (
        <Block title={t('report.service')}>
          {s.first_in ? (
            <T>
              {t('report.duration', {
                in: hm(s.first_in),
                out: hm(s.last_out ?? new Date()),
                h: formatDuration(
                  (Date.parse(s.last_out ?? new Date().toISOString()) - Date.parse(s.first_in)) / 60_000,
                ),
              })}
            </T>
          ) : null}
          {s.people.map((p) => (
            <View key={p.profile_id}>
              <T v="footnote">{p.name}</T>
              <T v="footnote" muted>
                {p.out
                  ? t('report.row', {
                      in: hm(p.in),
                      out: hm(p.out),
                      h: formatDuration(p.worked_min),
                      p: formatDuration(p.break_min),
                    })
                  : `${hm(p.in)} → ${t('report.stillIn')}`}
              </T>
            </View>
          ))}
          <T v="footnote">
            {t('report.teamHours')}: {formatDuration(s.team_worked_min)}
          </T>
          {s.expenses_cents != null ? (
            <View>
              <T v="footnote">
                {t('report.expenses')}: {formatMoney(s.expenses_cents)}
              </T>
              {(s.expenses ?? []).map((x, i) => (
                <T key={i} v="footnote" muted>
                  {t(`expenseCategory.${x.category}`)} · {x.name} · {formatMoney(x.amount_cents)}
                </T>
              ))}
            </View>
          ) : null}
          <Field
            label={t('report.notes')}
            placeholder={t('report.notesHint')}
            multiline
            maxLength={2000}
            value={notes ?? s.notes ?? ''}
            onChangeText={setNotes}
            style={{ height: 110, paddingTop: 12, textAlignVertical: 'top' }}
          />
        </Block>
      ) : null}
      {d ? (
        <Block title={t('report.mine')}>
          <T v="footnote">
            {t('report.worked')}: {formatDuration(d.mine.worked_min)}
          </T>
          <T v="footnote">
            {t('report.pause')}: {formatDuration(d.mine.break_min)}
          </T>
          <T v="footnote">
            {t('report.spent')}: {formatMoney(d.mine.expenses_cents)}
          </T>
          {d.mine.expenses.map((x, i) => (
            <T key={i} v="footnote" muted>
              {t(`expenseCategory.${x.category}`)} · {formatMoney(x.amount_cents)}
            </T>
          ))}
        </Block>
      ) : null}
      {err ? (
        <View role="alert">
          <T v="footnote" color={c.bad}>
            {err}
          </T>
        </View>
      ) : null}
      <Button label={t('report.save')} disabled={busy} onPress={() => void save()} />
    </Sheet>
  );
}

/** M-12 Correggi l'ora di arrivo (R-36). */
export function FixArrivalSheet({ oz, onClose, onDone }: { oz: OzCase | null; onClose(): void; onDone(): void }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const [val, setVal] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setVal(oz ? hm(oz.clockInAt) : '');
    setErr(null);
  }, [oz]);
  async function save() {
    if (!oz) return;
    if (!/^\d{1,2}:\d{2}$/.test(val)) return setErr(errorText('VALIDATION'));
    const at = romeToUtc(shiftDay(new Date(oz.clockInAt)), val.padStart(5, '0'));
    // R-36: non nel futuro (anche il server lo controlla: FUTURE_TIME)
    if (at.getTime() > Date.now()) return setErr(t('servizio.fixFuture'));
    setBusy(true);
    const { error } = await supabase.rpc('resolve_out_of_zone', {
      p_time_entry_id: oz.entryId,
      p_mode: 'arrival_corrected',
      p_arrival_at: at.toISOString(),
    });
    setBusy(false);
    if (error)
      return setErr(
        error.message === 'FUTURE_TIME'
          ? t('servizio.fixFuture')
          : error.message === 'VALIDATION'
            ? t('servizio.fixBreak')
            : errorText(error.message),
      );
    onDone();
  }
  return (
    <Sheet visible={!!oz} title={t('servizio.fixTitle')} cancelLabel={t('common.cancel')} onClose={onClose}>
      <T>{oz ? t('servizio.fixText', { nome: oz.name, ora: hm(oz.clockInAt) }) : ''}</T>
      <Field label={t('servizio.fixField')} value={val} onChangeText={setVal} inputMode="numeric" />
      {err ? (
        <View role="alert">
          <T v="footnote" color={c.bad}>
            {err}
          </T>
        </View>
      ) : null}
      <Button label={t('servizio.fixSave')} disabled={busy} onPress={() => void save()} />
    </Sheet>
  );
}
