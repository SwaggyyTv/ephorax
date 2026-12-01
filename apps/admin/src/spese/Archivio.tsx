'use client';
// A-10 scheda Archivio (09; R-78). Per ogni mese le note approvate con lo stato dell'archivio: Da generare (con Genera,
// archive-expense-report), Pronto, Scaricato, Con backup, Spazio liberato. Spazio occupato dalle foto (storage_status).
// Scarica tutti i PDF (ZIP): lo crea il browser con client-zip dai PDF scaricati con URL firmati, poi
// mark_archive_downloaded. "Ho salvato l'archivio, libera lo spazio" solo con PDF scaricati e copiati dal backup
// (altrimenti "In attesa del backup di stanotte"), con la conferma di R-78 → purge-receipts. T-31b, TC-89b.
import { errorText, formatRome, t } from '@ephorax/shared';
import { downloadZip } from 'client-zip';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth';
import { callFn } from '../operatori/data';
import { supabase } from '../supabase';
import { LoadError } from '../ui/LoadError';
import { Modal } from '../ui/Modal';

interface Row {
  id: string;
  profile_id: string;
  period_month: string;
  archive_status: 'none' | 'ready' | 'purged';
  archive_path: string | null;
  archive_downloaded_at: string | null;
  archive_backed_up_at: string | null;
  person: { full_name: string } | null;
}
type St = 'none' | 'ready' | 'downloaded' | 'backedUp' | 'purged';
const stateOf = (r: Row): St =>
  r.archive_status === 'purged' ? 'purged' : r.archive_status === 'none' ? 'none' : r.archive_backed_up_at ? 'backedUp' : r.archive_downloaded_at ? 'downloaded' : 'ready';
const CHIP: Record<St, string> = { none: 'chip-warn', ready: 'chip-muted', downloaded: 'chip-muted', backedUp: 'chip-ok', purged: 'chip-muted' };
const monthLabel = (m: string) => formatRome(new Date(`${m.slice(0, 7)}-15T12:00:00Z`), 'LLLL yyyy');

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Archivio() {
  const { requireAal2 } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [space, setSpace] = useState<{ mb: number; limit: number } | null>(null);
  const [error, setError] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [purging, setPurging] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const sb = supabase();
    const [r, s] = await Promise.all([
      sb
        .from('expense_reports')
        .select('id, profile_id, period_month, archive_status, archive_path, archive_downloaded_at, archive_backed_up_at, person:profiles!expense_reports_profile_id_fkey(full_name)')
        .eq('status', 'approved')
        .order('period_month', { ascending: false }),
      sb.rpc('storage_status'),
    ]);
    if (r.error) return setError(true);
    setRows(r.data as unknown as Row[]);
    const d = (s.data as { data?: { receipts_mb?: number; archives_mb?: number; storage_limit_mb?: number } } | null)?.data;
    setSpace(d && d.receipts_mb !== undefined ? { mb: Math.round(Number(d.receipts_mb) + Number(d.archives_mb ?? 0)), limit: Number(d.storage_limit_mb ?? 1024) } : null);
    setError(false);
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);

  async function generate(r: Row) {
    if (!(await requireAal2())) return;
    setMsg(null);
    setBusy(true);
    try {
      await callFn('archive-expense-report', { report_id: r.id });
    } catch (e) {
      setMsg(errorText((e as Error).message));
    }
    setBusy(false);
    await reload();
  }

  async function signed(path: string): Promise<string | null> {
    const { data } = await supabase().storage.from('archives').createSignedUrl(path, 600);
    return data?.signedUrl ?? null;
  }

  async function downloadOne(r: Row) {
    if (!r.archive_path || !(await requireAal2())) return;
    const url = await signed(r.archive_path);
    if (!url) return setMsg(errorText('NOT_FOUND'));
    save(await (await fetch(url)).blob(), `${r.period_month.slice(0, 7)}-${r.person?.full_name ?? r.profile_id}.pdf`);
    await supabase().rpc('mark_archive_downloaded', { p_report_ids: [r.id] });
    await reload();
  }

  async function downloadAll(month: string, list: Row[]) {
    if (!(await requireAal2())) return;
    setMsg(null);
    setBusy(true);
    const ready = list.filter((r) => r.archive_status === 'ready' && r.archive_path);
    const files: { name: string; input: Response }[] = [];
    for (const r of ready) {
      const url = await signed(r.archive_path!);
      if (url) files.push({ name: `${month.slice(0, 7)}-${r.person?.full_name ?? r.profile_id}.pdf`, input: await fetch(url) });
    }
    // R-78: lo ZIP lo crea il browser, senza ricomprimere i PDF
    if (files.length) {
      save(await downloadZip(files).blob(), `archivio-note-spese-${month.slice(0, 7)}.zip`);
      await supabase().rpc('mark_archive_downloaded', { p_report_ids: ready.map((r) => r.id) });
    }
    setBusy(false);
    await reload();
  }

  async function purge(month: string) {
    if (!(await requireAal2())) return;
    setBusy(true);
    setMsg(null);
    try {
      const out = await callFn<{ files: number; freed_mb: number }>('purge-receipts', { month });
      setToast(t('spese.archive.freed', { n: out.files, mb: Math.round(out.freed_mb * 10) / 10 }));
    } catch (e) {
      setMsg(errorText((e as Error).message));
    }
    setBusy(false);
    setPurging(null);
    await reload();
  }

  const months = [...new Set((rows ?? []).map((r) => r.period_month))];
  return (
    <>
      {error ? <LoadError onRetry={() => void reload()} /> : null}
      {msg ? (
        <p role="alert" className="error">
          {msg}
        </p>
      ) : null}
      {toast ? (
        <div className="notice" role="status">
          {toast}
        </div>
      ) : null}
      {space ? <p className="muted">{t('spese.archive.space', { mb: space.mb, limit: space.limit })}</p> : null}
      {rows && !months.length ? <p className="muted">{t('spese.archive.none')}</p> : null}
      {months.map((m) => {
        const list = (rows ?? []).filter((r) => r.period_month === m);
        const open = list.filter((r) => r.archive_status === 'ready');
        const canFree = open.length > 0 && open.every((r) => r.archive_downloaded_at && r.archive_backed_up_at);
        const waitBackup = open.some((r) => !r.archive_backed_up_at);
        return (
          <section key={m} className="form">
            <h2>{monthLabel(m)}</h2>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t('spese.archive.operator')}</th>
                    <th>{t('spese.archive.state')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {list.map((r) => {
                    const st = stateOf(r);
                    return (
                      <tr key={r.id}>
                        <td>{r.person?.full_name}</td>
                        <td>
                          <span className={`chip ${CHIP[st]}`}>{t(`spese.archive.st.${st}`)}</span>
                        </td>
                        <td>
                          {st === 'none' ? (
                            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void generate(r)}>
                              {t('spese.archive.generate')}
                            </button>
                          ) : st !== 'purged' ? (
                            <button type="button" className="btn btn-link" disabled={busy} onClick={() => void downloadOne(r)}>
                              {t('spese.archive.download')}
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="toolbar">
              <button type="button" className="btn btn-secondary" disabled={busy || !open.length} onClick={() => void downloadAll(m, list)}>
                {t('spese.archive.zip')}
              </button>
              <button type="button" className="btn btn-danger" disabled={busy || !canFree} onClick={() => setPurging(m)}>
                {t('spese.archive.free')}
              </button>
              {waitBackup ? <span className="muted">{t('spese.archive.waitBackup')}</span> : null}
            </div>
          </section>
        );
      })}
      {purging ? (
        <Modal title={t('spese.archive.free')} onClose={() => setPurging(null)}>
          <div className="form">
            <p>
              {t('spese.archive.confirm', {
                n: (rows ?? []).filter((r) => r.period_month === purging && r.archive_status === 'ready').length,
                mese: monthLabel(purging),
              })}
            </p>
            <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void purge(purging)}>
              {t('spese.archive.confirmGo')}
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
