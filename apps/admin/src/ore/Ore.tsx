'use client';
// A-09 Ore (09): chip del mese aperto/chiuso, Chiudi/Riapri (close_month, reopen_month; R-42), riquadri, filtri
// nell'URL (?month=&op=&project=&day=&status=), tabella con chip di stato, Correggi (correct_time_entry, R-40; D-17),
// Conferma fine (confirm_end, R-30), turni passati senza entrate "Servizio mai aperto" (06). T-22, TC-83, TC-84, TC-362.
import {
  correctionTimes,
  errorText,
  formatDuration,
  formatLocalDate,
  formatRome,
  shiftDay,
  t,
  TID,
} from '@ephorax/shared';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useAuth } from '../auth';
import { PageHead } from '../Shell';
import { supabase } from '../supabase';
import { LoadError } from '../ui/LoadError';
import { Modal } from '../ui/Modal';

interface Row {
  time_entry_id: string | null;
  shift_id: string;
  profile_id: string;
  profile: string;
  project_id: string;
  project: string;
  day: string;
  planned_start: string;
  planned_end: string;
  clock_in: string | null;
  clock_out: string | null;
  worked_min: number;
  flags: string[];
}

const STATUS = [
  'out_of_zone',
  'open',
  'end_requested',
  'corrected',
  'closed_by_tl',
  'clock_skew',
  'never_opened',
] as const;
const CHIP: Record<string, string> = {
  open: 'chip-ok',
  end_requested: 'chip-warn',
  out_of_zone: 'chip-warn',
  corrected: 'chip-muted',
  closed_by_tl: 'chip-muted',
  clock_skew: 'chip-warn',
  never_opened: 'chip-muted',
};
const hm = (iso: string) => formatRome(new Date(iso), 'HH:mm');
const lastDay = (m: string) => {
  const d = new Date(`${m}-01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1, 0);
  return d.toISOString().slice(0, 10);
};
const monthName = (m: string) => formatRome(new Date(`${m}-15T12:00:00Z`), 'LLLL');
const cap = (s: string) => s.charAt(0).toLocaleUpperCase('it') + s.slice(1);

export function Ore() {
  const { requireAal2 } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const month = params.get('month') ?? shiftDay(new Date()).slice(0, 7);
  const f = {
    op: params.get('op') ?? '',
    project: params.get('project') ?? '',
    day: params.get('day') ?? '',
    status: params.get('status') ?? '',
  };
  const [rows, setRows] = useState<Row[] | null>(null);
  const [closed, setClosed] = useState(false);
  const [error, setError] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [fix, setFix] = useState<Row | null>(null);
  const [modal, setModal] = useState<'close' | 'reopen' | null>(null);

  const reload = useCallback(async () => {
    const sb = supabase();
    const [r, mc] = await Promise.all([
      sb.rpc('hours_report', { p_from: `${month}-01`, p_to: lastDay(month) }),
      sb.from('month_closures').select('month, reopened_at').eq('month', `${month}-01`),
    ]);
    if (r.error || mc.error) return setError(true);
    setRows((r.data as { data: { rows: Row[] } }).data.rows);
    setClosed(((mc.data ?? []) as { reopened_at: string | null }[]).some((x) => !x.reopened_at));
    setError(false);
  }, [month]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const qsRef = useRef(params.toString());
  useEffect(() => {
    qsRef.current = params.toString();
  }, [params]);
  function setParam(next: Partial<typeof f> & { month?: string }) {
    // dall'ultimo indirizzo chiesto: router.replace lo aggiorna in ritardo e due filtri di fila si cancellerebbero
    const p = new URLSearchParams(qsRef.current);
    for (const [k, v] of Object.entries(next)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    const qs = p.toString();
    qsRef.current = qs;
    router.replace(qs ? `${path}?${qs}` : path);
  }
  function resetFilters() {
    setParam({ op: '', project: '', day: '', status: '' });
  }

  async function confirmEnd(r: Row) {
    if (!(await requireAal2())) return;
    setMsg(null);
    const { error: e } = await supabase().rpc('confirm_end', { p_time_entry_id: r.time_entry_id });
    if (e) setMsg(errorText(e.message));
    await reload();
  }

  const all = rows ?? [];
  const ops = useMemo(
    () => [...new Map(all.map((r) => [r.profile_id, r.profile])).entries()].sort((a, b) => a[1].localeCompare(b[1])),
    [all],
  );
  const projects = useMemo(
    () => [...new Map(all.map((r) => [r.project_id, r.project])).entries()].sort((a, b) => a[1].localeCompare(b[1])),
    [all],
  );
  const shown = all.filter(
    (r) =>
      (!f.op || r.profile_id === f.op) &&
      (!f.project || r.project_id === f.project) &&
      (!f.day || r.day === f.day) &&
      (!f.status || r.flags.includes(f.status)),
  );
  const entries = all.filter((r) => r.time_entry_id);
  const tiles: [string, string][] = [
    ['total', formatDuration(shown.reduce((s, r) => s + r.worked_min, 0))],
    ['out_of_zone', String(entries.filter((r) => r.flags.includes('out_of_zone')).length)],
    ['corrected', String(entries.filter((r) => r.flags.includes('corrected')).length)],
    ['never_opened', String(new Set(all.filter((r) => !r.time_entry_id).map((r) => r.shift_id)).size)],
  ];
  const mese = monthName(month);

  return (
    <>
      <PageHead title={t('admin.nav.ore')} />
      <div className="toolbar">
        <span className={`chip ${closed ? 'chip-bad' : 'chip-ok'}`}>
          {t(closed ? 'admin.ore.closed' : 'admin.ore.open', { mese: cap(mese) })}
        </span>
        {closed ? (
          <button type="button" className="btn btn-secondary" onClick={() => setModal('reopen')}>
            {t('admin.ore.reopen')}
          </button>
        ) : (
          <button type="button" className="btn btn-secondary" onClick={() => setModal('close')}>
            {t('admin.ore.close', { mese })}
          </button>
        )}
        <label className="field-inline">
          <span>{t('admin.ore.month')}</span>
          <input
            type="month"
            value={month}
            aria-label={t('admin.ore.month')}
            onChange={(e) => e.target.value && setParam({ month: e.target.value, day: '' })}
          />
        </label>
      </div>
      {closed ? <p className="muted">{t('admin.ore.closedText')}</p> : null}
      <div className="tiles">
        {tiles.map(([k, v]) => (
          <div key={k} className="tile" data-testid={TID.statTile(k)}>
            <span className="tile-label">{t(`admin.ore.tiles.${k}`)}</span>
            <strong className="tile-value">{v}</strong>
          </div>
        ))}
      </div>
      <div className="toolbar">
        <label className="field-inline">
          <span>{t('admin.ore.operator')}</span>
          <select aria-label={t('admin.ore.operator')} value={f.op} onChange={(e) => setParam({ op: e.target.value })}>
            <option value="">{t('admin.ore.all')}</option>
            {ops.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="field-inline">
          <span>{t('admin.ore.project')}</span>
          <select
            aria-label={t('admin.ore.project')}
            value={f.project}
            onChange={(e) => setParam({ project: e.target.value })}
          >
            <option value="">{t('admin.ore.all')}</option>
            {projects.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="field-inline">
          <span>{t('admin.ore.day')}</span>
          <input
            type="date"
            aria-label={t('admin.ore.day')}
            value={f.day}
            min={`${month}-01`}
            max={lastDay(month)}
            onChange={(e) => setParam({ day: e.target.value })}
          />
        </label>
        <label className="field-inline">
          <span>{t('admin.ore.status')}</span>
          <select
            aria-label={t('admin.ore.status')}
            value={f.status}
            onChange={(e) => setParam({ status: e.target.value })}
          >
            <option value="">{t('admin.ore.all')}</option>
            {STATUS.map((s) => (
              <option key={s} value={s}>
                {t(`admin.ore.statusOpt.${s}`)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn btn-link" onClick={resetFilters}>
          {t('admin.ore.reset')}
        </button>
        <span className="muted">
          {t('admin.ore.count', { n: shown.filter((r) => r.time_entry_id).length, tot: entries.length })}
        </span>
      </div>
      {error ? <LoadError onRetry={() => void reload()} /> : null}
      {msg ? (
        <p role="alert" className="error">
          {msg}
        </p>
      ) : null}
      {rows ? (
        shown.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  {(['operator', 'project', 'day', 'planned', 'clocked', 'hours', 'status'] as const).map((k) => (
                    <th key={k}>{t(`admin.ore.cols.${k}`)}</th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.time_entry_id ?? `${r.shift_id}-${r.profile_id}`}>
                    <td>{r.profile}</td>
                    <td>{r.project}</td>
                    <td>{formatLocalDate(r.day)}</td>
                    <td>{`${hm(r.planned_start)}–${hm(r.planned_end)}`}</td>
                    <td>{r.clock_in ? `${hm(r.clock_in)} → ${r.clock_out ? hm(r.clock_out) : '…'}` : '—'}</td>
                    <td>{r.time_entry_id ? formatDuration(r.worked_min) : '—'}</td>
                    <td>
                      {r.flags.map((fl) => (
                        <span key={fl} className={`chip ${CHIP[fl] ?? 'chip-muted'}`}>
                          {t(`admin.ore.chip.${fl}`)}
                        </span>
                      ))}
                    </td>
                    <td>
                      {r.time_entry_id && !closed ? (
                        <button type="button" className="btn btn-secondary" onClick={() => setFix(r)}>
                          {t('admin.ore.fix')}
                        </button>
                      ) : null}{' '}
                      {r.flags.includes('end_requested') && !closed ? (
                        <button type="button" className="btn btn-primary" onClick={() => void confirmEnd(r)}>
                          {t('admin.ore.confirmEnd')}
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">{t('admin.ore.none')}</p>
        )
      ) : null}
      {fix ? (
        <Correct
          row={fix}
          onClose={() => setFix(null)}
          onDone={() => {
            setFix(null);
            void reload();
          }}
        />
      ) : null}
      {modal ? (
        <MonthModal
          kind={modal}
          month={month}
          onClose={() => setModal(null)}
          onDone={() => {
            setModal(null);
            void reload();
          }}
        />
      ) : null}
    </>
  );
}

/** R-40: Entrata, Uscita, "La posizione era corretta", Motivo obbligatorio (min 5 caratteri). */
function Correct({ row, onClose, onDone }: { row: Row; onClose(): void; onDone(): void }) {
  const { requireAal2 } = useAuth();
  const [inHM, setIn] = useState(row.clock_in ? hm(row.clock_in) : '');
  const [outHM, setOut] = useState(row.clock_out ? hm(row.clock_out) : '');
  const [clearOz, setClearOz] = useState(false);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!row.clock_in) return;
    if (reason.trim().length < 5) return setErr(errorText('REASON_REQUIRED'));
    const times = correctionTimes(new Date(row.clock_in), inHM, outHM);
    if (!times) return setErr(errorText('VALIDATION'));
    if (!(await requireAal2())) return;
    const { error } = await supabase().rpc('correct_time_entry', {
      p_time_entry_id: row.time_entry_id,
      p_clock_in_at: times.in.toISOString(),
      p_clock_out_at: times.out?.toISOString() ?? null,
      p_clear_out_of_zone: clearOz,
      p_reason: reason.trim(),
    });
    if (error) return setErr(errorText(error.message));
    onDone();
  }
  return (
    <Modal title={t('hours.fixTitle')} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="form">
        <p className="muted">{`${row.profile} · ${row.project} · ${formatLocalDate(row.day)}`}</p>
        <label className="field">
          <span>{t('hours.in')}</span>
          <input
            value={inHM}
            onChange={(e) => setIn(e.target.value)}
            placeholder={t('hours.timeHint')}
            aria-label={t('hours.in')}
          />
        </label>
        <label className="field">
          <span>{t('hours.out')}</span>
          <input
            value={outHM}
            onChange={(e) => setOut(e.target.value)}
            placeholder={t('hours.timeHint')}
            aria-label={t('hours.out')}
          />
        </label>
        {row.flags.includes('out_of_zone') ? (
          <label className="check">
            <input
              type="checkbox"
              checked={clearOz}
              onChange={(e) => setClearOz(e.target.checked)}
              aria-label={t('hours.clearOz')}
            />
            <span>{t('hours.clearOz')}</span>
          </label>
        ) : null}
        <label className="field">
          <span>{t('hours.reason')}</span>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={300}
            aria-label={t('hours.reason')}
          />
        </label>
        {err ? (
          <p role="alert" className="error">
            {err}
          </p>
        ) : null}
        <button type="submit" className="btn btn-primary">
          {t('hours.save')}
        </button>
      </form>
    </Modal>
  );
}

/** R-42: Chiudi il mese (aperte → OPEN_ENTRIES) o Riapri con motivo. */
function MonthModal({
  kind,
  month,
  onClose,
  onDone,
}: {
  kind: 'close' | 'reopen';
  month: string;
  onClose(): void;
  onDone(): void;
}) {
  const { requireAal2 } = useAuth();
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const mese = monthName(month);
  const label = kind === 'close' ? t('admin.ore.close', { mese }) : t('admin.ore.reopen');
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (kind === 'reopen' && reason.trim().length < 5) return setErr(errorText('REASON_REQUIRED'));
    if (!(await requireAal2())) return;
    const { error } =
      kind === 'close'
        ? await supabase().rpc('close_month', { p_month: `${month}-01` })
        : await supabase().rpc('reopen_month', { p_month: `${month}-01`, p_reason: reason.trim() });
    if (error) return setErr(errorText(error.message));
    onDone();
  }
  return (
    <Modal title={label} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="form">
        <p>{kind === 'close' ? t('admin.ore.closeText', { mese }) : t('admin.ore.reopenText', { mese })}</p>
        {kind === 'reopen' ? (
          <label className="field">
            <span>{t('hours.reason')}</span>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={300}
              aria-label={t('hours.reason')}
            />
          </label>
        ) : null}
        {err ? (
          <p role="alert" className="error">
            {err}
          </p>
        ) : null}
        <button type="submit" className={`btn ${kind === 'close' ? 'btn-primary' : 'btn-danger'}`}>
          {label}
        </button>
      </form>
    </Modal>
  );
}
