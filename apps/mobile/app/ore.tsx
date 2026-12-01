// M-27 Ore di oggi (08): richieste di fine in attesa quando il TL non è in servizio (R-30, confirm_end / deny_end),
// timbrature di oggi e quelle ancora aperte, Correggi (R-40, correct_time_entry; sulla propria vale D-17), turni di oggi
// finiti senza entrate "servizio mai aperto" (06, hours_report con never_opened). T-22, TC-361.
import { addLocalDays, correctionTimes, errorText, formatDuration, formatRome, shiftDay } from '@ephorax/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { supabase } from '../src/supabase';
import { useTheme } from '../src/theme';
import { Block, Button, Check, Field, Screen, Sheet, T, Toast } from '../src/ui';

export interface HoursRow {
  time_entry_id: string | null;
  shift_id: string;
  is_tl: boolean;
  end_requested_at: string | null;
  profile_id: string;
  profile: string;
  project: string;
  day: string;
  planned_start: string;
  planned_end: string;
  clock_in: string | null;
  clock_out: string | null;
  worked_min: number;
  flags: string[];
}

const hm = (iso: string) => formatRome(new Date(iso), 'HH:mm');

async function report(from: string, to: string, status: string | null): Promise<HoursRow[]> {
  const { data, error } = await supabase.rpc('hours_report', { p_from: from, p_to: to, p_status: status });
  if (error) throw new Error(error.message);
  return (data as { data: { rows: HoursRow[] } }).data.rows;
}

async function loadToday(): Promise<HoursRow[]> {
  const today = shiftDay(new Date());
  // oggi + le timbrature ancora aperte dei giorni prima (un turno può passare la mezzanotte o restare aperto)
  const [a, b] = await Promise.all([report(today, today, null), report(addLocalDays(today, -31), today, 'open')]);
  const seen = new Set(a.map((r) => r.time_entry_id).filter(Boolean));
  return [...a, ...b.filter((r) => !seen.has(r.time_entry_id))];
}

export default function Ore() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['hours-today'], queryFn: loadToday });
  const [fix, setFix] = useState<HoursRow | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const rows = q.data ?? [];
  const entries = rows.filter((r) => r.time_entry_id);
  const never = rows.filter((r) => !r.time_entry_id);
  // R-30: la conferma passa all'admin quando il TL del turno non è in servizio
  const pending = entries.filter(
    (r) =>
      r.flags.includes('end_requested') &&
      !entries.some(
        (x) => x.shift_id === r.shift_id && x.is_tl && x.profile_id !== r.profile_id && x.flags.includes('open'),
      ),
  );
  const shifts = [...new Set(never.map((r) => r.shift_id))];

  async function act(fn: 'confirm_end' | 'deny_end', id: string) {
    setErr(null);
    const { error } = await supabase.rpc(fn, { p_time_entry_id: id });
    if (error) setErr(errorText(error.message));
    void qc.invalidateQueries({ queryKey: ['hours-today'] });
  }

  return (
    <Screen title={t('tabs.ore')}>
      {pending.length ? (
        <Block title={t('hours.pending')}>
          {pending.map((r) => (
            <View key={r.time_entry_id} style={{ gap: 8, paddingVertical: 6 }}>
              <T>
                {t('hours.pendingRow', {
                  nome: r.profile,
                  progetto: r.project,
                  ora: r.end_requested_at ? hm(r.end_requested_at) : '',
                })}
              </T>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Button label={t('hours.confirm')} onPress={() => void act('confirm_end', r.time_entry_id!)} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    kind="secondary"
                    label={t('hours.notYet')}
                    onPress={() => void act('deny_end', r.time_entry_id!)}
                  />
                </View>
              </View>
            </View>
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
      <View role="list" style={{ gap: 8 }}>
        {entries.map((r) => {
          const flags = r.flags.filter((f) => f !== 'open').map((f) => t(`hours.flag.${f}`));
          const line = [
            t('hours.row', {
              progetto: r.project,
              in: hm(r.clock_in!),
              out: r.clock_out ? hm(r.clock_out) : t('hours.running'),
            }),
            ...flags,
          ].join(' · ');
          return (
            <View
              key={r.time_entry_id}
              role="listitem"
              style={{ backgroundColor: c.surface, borderRadius: 12, padding: 14, gap: 6 }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T>{r.profile}</T>
                <T>{formatDuration(r.worked_min)}</T>
              </View>
              <T v="footnote" muted>
                {line}
              </T>
              <View style={{ alignSelf: 'flex-start' }}>
                <Button kind="secondary" label={t('hours.fix')} onPress={() => setFix(r)} />
              </View>
            </View>
          );
        })}
      </View>
      {q.isSuccess && !entries.length ? <T muted>{t('hours.none')}</T> : null}
      {shifts.map((id) => {
        const rs = never.filter((r) => r.shift_id === id);
        const r = rs[0]!;
        return (
          <View key={id} style={{ gap: 2, paddingVertical: 6 }}>
            <T muted>
              {t('hours.never', { progetto: r.project, orario: `${hm(r.planned_start)}–${hm(r.planned_end)}` })}
            </T>
            <T v="footnote" muted>
              {t('hours.neverPeople', { nomi: rs.map((x) => x.profile).join(', ') })}
            </T>
          </View>
        );
      })}
      <CorrectSheet
        row={fix}
        onClose={() => setFix(null)}
        onDone={() => {
          setFix(null);
          setToast(t('hours.saved'));
          void qc.invalidateQueries({ queryKey: ['hours-today'] });
        }}
      />
      <Toast text={toast} onHide={() => setToast(null)} />
    </Screen>
  );
}

/** Correzione R-40: Entrata, Uscita, "La posizione era corretta", Motivo obbligatorio (min 5 caratteri). */
function CorrectSheet({ row, onClose, onDone }: { row: HoursRow | null; onClose(): void; onDone(): void }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const [inHM, setIn] = useState('');
  const [outHM, setOut] = useState('');
  const [clearOz, setClearOz] = useState(false);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setIn(row?.clock_in ? hm(row.clock_in) : '');
    setOut(row?.clock_out ? hm(row.clock_out) : '');
    setClearOz(false);
    setReason('');
    setErr(null);
  }, [row]);
  async function save() {
    if (!row?.clock_in) return;
    if (reason.trim().length < 5) return setErr(errorText('REASON_REQUIRED'));
    const times = correctionTimes(new Date(row.clock_in), inHM, outHM);
    if (!times) return setErr(errorText('VALIDATION'));
    setBusy(true);
    const { error } = await supabase.rpc('correct_time_entry', {
      p_time_entry_id: row.time_entry_id,
      p_clock_in_at: times.in.toISOString(),
      p_clock_out_at: times.out?.toISOString() ?? null,
      p_clear_out_of_zone: clearOz,
      p_reason: reason.trim(),
    });
    setBusy(false);
    if (error) return setErr(errorText(error.message));
    onDone();
  }
  return (
    <Sheet visible={!!row} title={t('hours.fixTitle')} cancelLabel={t('common.cancel')} onClose={onClose}>
      <T v="footnote" muted>
        {row ? `${row.profile} · ${row.project}` : ''}
      </T>
      <Field label={t('hours.in')} value={inHM} onChangeText={setIn} inputMode="numeric" />
      <Field label={t('hours.out')} value={outHM} onChangeText={setOut} inputMode="numeric" />
      {row?.flags.includes('out_of_zone') ? (
        <Check label={t('hours.clearOz')} checked={clearOz} onChange={setClearOz} />
      ) : null}
      <Field label={t('hours.reason')} value={reason} onChangeText={setReason} maxLength={300} />
      {err ? (
        <View role="alert">
          <T v="footnote" color={c.bad}>
            {err}
          </T>
        </View>
      ) : null}
      <Button label={t('hours.save')} disabled={busy} onPress={() => void save()} />
    </Sheet>
  );
}
