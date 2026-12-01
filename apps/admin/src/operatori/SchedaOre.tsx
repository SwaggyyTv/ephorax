'use client';
// A-06 scheda "Ore e report" (09): riquadri totale e per progetto, tabella Giorno, Progetto, Previsto, Timbrato, Ore,
// Stato (hours_report filtrato sull'operatore), Esporta Excel / PDF (export-hours). T-23, TC-86.
import { errorText, formatDuration, formatLocalDate, formatRome, shiftDay, t } from '@ephorax/shared';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth';
import { exportHours } from '../ore/exportHours';
import { lastDay } from '../report/Report';
import { supabase } from '../supabase';
import { LoadError } from '../ui/LoadError';

interface Row {
  time_entry_id: string | null;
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

export function SchedaOre({ profileId }: { profileId: string }) {
  const { requireAal2 } = useAuth();
  const [month, setMonth] = useState(() => shiftDay(new Date()).slice(0, 7));
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const reload = useCallback(async () => {
    const { data, error: e } = await supabase().rpc('hours_report', {
      p_from: `${month}-01`,
      p_to: lastDay(month),
      p_profile_id: profileId,
    });
    if (e) return setError(true);
    setRows((data as { data: { rows: Row[] } }).data.rows);
    setError(false);
  }, [month, profileId]);
  useEffect(() => {
    void reload();
  }, [reload]);
  async function doExport(format: 'xlsx' | 'pdf') {
    if (!(await requireAal2())) return;
    setMsg(null);
    const code = await exportHours({ p_from: `${month}-01`, p_to: lastDay(month), p_profile_id: profileId }, format);
    if (code) setMsg(errorText(code));
  }
  const list = rows ?? [];
  const projects = [...new Set(list.filter((r) => r.time_entry_id).map((r) => r.project))].sort();
  const sum = (p?: string) => list.filter((r) => !p || r.project === p).reduce((s, r) => s + r.worked_min, 0);
  return (
    <>
      <div className="toolbar">
        <label className="field-inline">
          <span>{t('admin.report.period')}</span>
          <input
            type="month"
            value={month}
            aria-label={t('admin.report.period')}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
          />
        </label>
        <button type="button" className="btn btn-secondary" onClick={() => void doExport('xlsx')}>
          {t('admin.report.xlsx')}
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => void doExport('pdf')}>
          {t('admin.report.pdf')}
        </button>
      </div>
      {msg ? (
        <p role="alert" className="error">
          {msg}
        </p>
      ) : null}
      {error ? <LoadError onRetry={() => void reload()} /> : null}
      <div className="tiles">
        <div className="tile">
          <span className="tile-label">{t('admin.report.totalTile')}</span>
          <strong className="tile-value">{formatDuration(sum())}</strong>
        </div>
        {projects.map((p) => (
          <div key={p} className="tile">
            <span className="tile-label">{p}</span>
            <strong className="tile-value">{formatDuration(sum(p))}</strong>
          </div>
        ))}
      </div>
      {rows && list.length ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                {(['day', 'project', 'planned', 'clocked', 'hours', 'status'] as const).map((k) => (
                  <th key={k}>{t(`admin.ore.cols.${k}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((r, i) => (
                <tr key={r.time_entry_id ?? i}>
                  <td>{formatLocalDate(r.day)}</td>
                  <td>{r.project}</td>
                  <td>{`${hm(r.planned_start)}–${hm(r.planned_end)}`}</td>
                  <td>{r.clock_in ? `${hm(r.clock_in)} → ${r.clock_out ? hm(r.clock_out) : '…'}` : '—'}</td>
                  <td>{r.time_entry_id ? formatDuration(r.worked_min) : '—'}</td>
                  <td>
                    {r.flags.map((f) => (
                      <span key={f} className="chip chip-muted">
                        {t(`admin.ore.chip.${f}`)}
                      </span>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : rows ? (
        <p className="muted">{t('admin.report.none')}</p>
      ) : null}
    </>
  );
}
