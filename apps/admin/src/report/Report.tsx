'use client';
// A-11 Report (09): "Report ore per progetto", periodo (mese corrente di default), tabella Operatore × Progetto con
// ore nette (hours_report, R-02), colonna Totale, riga "Totale progetto". Clic su una riga → A-06 Ore e report con
// ritorno al Report. Esporta Excel / PDF (export-hours; R-95 hours.exported per i mesi interi). T-23, TC-86, TC-88, TC-364.
import { errorText, formatDuration, formatRome, shiftDay, t } from '@ephorax/shared';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth';
import { exportHours } from '../ore/exportHours';
import { PageHead } from '../Shell';
import { supabase } from '../supabase';
import { LoadError } from '../ui/LoadError';

interface Row {
  time_entry_id: string | null;
  profile_id: string;
  profile: string;
  project: string;
  worked_min: number;
}

export const lastDay = (m: string) => {
  const d = new Date(`${m}-01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1, 0);
  return d.toISOString().slice(0, 10);
};

export function Report() {
  const router = useRouter();
  const { requireAal2 } = useAuth();
  const [month, setMonth] = useState(() => shiftDay(new Date()).slice(0, 7));
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    const { data, error: e } = await supabase().rpc('hours_report', { p_from: `${month}-01`, p_to: lastDay(month) });
    if (e) return setError(true);
    setRows((data as { data: { rows: Row[] } }).data.rows.filter((r) => r.time_entry_id));
    setError(false);
  }, [month]);
  useEffect(() => {
    void reload();
  }, [reload]);

  async function doExport(format: 'xlsx' | 'pdf') {
    if (!(await requireAal2())) return;
    setBusy(true);
    setMsg(null);
    const code = await exportHours({ p_from: `${month}-01`, p_to: lastDay(month) }, format);
    setBusy(false);
    if (code) setMsg(errorText(code));
  }

  const list = rows ?? [];
  const projects = [...new Set(list.map((r) => r.project))].sort();
  const people = [...new Map(list.map((r) => [r.profile_id, r.profile])).entries()].sort((a, b) =>
    a[1].localeCompare(b[1]),
  );
  const sum = (f: (r: Row) => boolean) => list.filter(f).reduce((s, r) => s + r.worked_min, 0);
  const cell = (min: number) => (min ? formatDuration(min) : '—');

  return (
    <>
      <PageHead title={t('admin.nav.report')} />
      <div className="toolbar">
        <strong>{t('admin.report.title')}</strong>
        <label className="field-inline">
          <span>{t('admin.report.period')}</span>
          <input
            type="month"
            value={month}
            aria-label={t('admin.report.period')}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
          />
        </label>
        <span className="muted">{formatRome(new Date(`${month}-15T12:00:00Z`), 'LLLL yyyy')}</span>
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void doExport('xlsx')}>
          {t('admin.report.xlsx')}
        </button>
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void doExport('pdf')}>
          {t('admin.report.pdf')}
        </button>
      </div>
      {error ? <LoadError onRetry={() => void reload()} /> : null}
      {msg ? (
        <p role="alert" className="error">
          {msg}
        </p>
      ) : null}
      {rows ? (
        people.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('admin.report.operator')}</th>
                  {projects.map((p) => (
                    <th key={p}>{p}</th>
                  ))}
                  <th>{t('admin.report.total')}</th>
                </tr>
              </thead>
              <tbody>
                {people.map(([id, name]) => (
                  <tr
                    key={id}
                    className="row-link"
                    onClick={() => router.push(`/operatori/scheda?id=${id}&tab=ore&from=report`)}
                  >
                    <td>{name}</td>
                    {projects.map((p) => (
                      <td key={p}>{cell(sum((r) => r.profile_id === id && r.project === p))}</td>
                    ))}
                    <td>
                      <strong>{cell(sum((r) => r.profile_id === id))}</strong>
                    </td>
                  </tr>
                ))}
                <tr>
                  <th scope="row">{t('admin.report.projectTotal')}</th>
                  {projects.map((p) => (
                    <td key={p}>
                      <strong>{cell(sum((r) => r.project === p))}</strong>
                    </td>
                  ))}
                  <td>
                    <strong>{cell(sum(() => true))}</strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">{t('admin.report.none')}</p>
        )
      ) : null}
    </>
  );
}
