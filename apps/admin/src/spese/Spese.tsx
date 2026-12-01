'use client';
// A-10 Note spese (09): "Note spese di {mese}", Sollecita chi non ha inviato (nudge_expense_report p_all, R-77), Esporta
// Excel / PDF (export-expenses). Riquadri: Da rimborsare agli operatori, Da fatturare al VIP (R-76, righe approvate),
// Note in attesa di approvazione. Tabella: Operatore, Stato, Spese, Totale, Da fatturare al VIP, azione ("Apri e decidi ›",
// Sollecita invio, "Apri ›"). Clic → modale con il dettaglio di M-26 e l'anteprima degli scontrini a destra
// (decide_expense_report, R-75). La propria nota in sola lettura: "Serve un altro admin per decidere" (D-17).
// Scheda Archivio (?tab=archivio, R-78) in Archivio.tsx (T-31b). T-31, TC-85, TC-396.
import { errorText, formatLocalDate, formatMoney, formatRome, t, TID } from '@ephorax/shared';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState, type MouseEvent } from 'react';
import { useAuth } from '../auth';
import { downloadExport } from '../ore/exportHours';
import { Archivio } from './Archivio';
import { PageHead } from '../Shell';
import { supabase } from '../supabase';
import { LoadError } from '../ui/LoadError';
import { Modal } from '../ui/Modal';

type Status = 'draft' | 'sent' | 'approved' | 'rejected';
interface Line {
  id: string;
  category: string;
  amount_cents: number;
  spent_on: string;
  vip_advance: boolean;
  status: Status;
  receipt_path: string;
  receipt_deleted_at: string | null;
  project: { code_name: string } | null;
}
interface Report {
  id: string;
  profile_id: string;
  period_month: string;
  status: Status;
  person: { full_name: string } | null;
  expenses: Line[];
}

const CHIP: Record<Status, string> = { draft: 'chip-warn', sent: 'chip-muted', approved: 'chip-ok', rejected: 'chip-bad' };
const sum = (l: Line[], f: (x: Line) => boolean = () => true) => l.filter(f).reduce((s, x) => s + x.amount_cents, 0);
const monthLabel = (m: string) => formatRome(new Date(`${m}-15T12:00:00Z`), 'LLLL yyyy');
const romeMonth = () => formatRome(new Date(), 'yyyy-MM');

export function Spese() {
  const params = useSearchParams();
  const router = useRouter();
  const { phase, requireAal2 } = useAuth();
  const me = phase.kind === 'ready' ? phase.profile.id : '';
  const month = params.get('month') || romeMonth();
  const [rows, setRows] = useState<Report[] | null>(null);
  const [otherAdmin, setOtherAdmin] = useState(true);
  const [error, setError] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const sb = supabase();
    const [r, ad] = await Promise.all([
      sb
        .from('expense_reports')
        .select(
          'id, profile_id, period_month, status, person:profiles!expense_reports_profile_id_fkey(full_name), expenses(id, category, amount_cents, spent_on, vip_advance, status, receipt_path, receipt_deleted_at, project:projects(code_name))',
        )
        .eq('period_month', `${month}-01`),
      sb.from('profiles').select('id').eq('system_role', 'admin').eq('active', true),
    ]);
    if (r.error || ad.error) return setError(true);
    const list = (r.data as unknown as Report[]).filter((x) => x.expenses.length || x.status !== 'draft');
    list.sort((a, b) => (a.person?.full_name ?? '').localeCompare(b.person?.full_name ?? ''));
    setRows(list);
    setOtherAdmin((ad.data as { id: string }[]).some((x) => x.id !== me));
    setError(false);
  }, [month, me]);
  useEffect(() => {
    void reload();
  }, [reload]);
  useEffect(() => {
    if (!toast) return;
    const h = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(h);
  }, [toast]);

  async function nudge(id: string | null) {
    if (!(await requireAal2())) return;
    setMsg(null);
    setBusy(true);
    const { data, error: e } = await supabase().rpc('nudge_expense_report', { p_report_id: id, p_all: id === null });
    setBusy(false);
    if (e) return setMsg(errorText(e.message));
    const n = (data as { data?: { nudged_count?: number } } | null)?.data?.nudged_count ?? 0;
    setToast(id === null ? t('spese.decide.nudged', { n }) : t('spese.decide.nudgedOne'));
    await reload();
  }
  async function doExport(format: 'xlsx' | 'pdf') {
    if (!(await requireAal2())) return;
    setBusy(true);
    setMsg(null);
    const code = await downloadExport('export-expenses', { month: `${month}-01`, format }, `note-spese-${month}.${format}`);
    setBusy(false);
    if (code) setMsg(errorText(code));
  }

  const list = rows ?? [];
  const lines = list.flatMap((r) => r.expenses);
  const tiles: [string, string, string][] = [
    ['reimburse', t('spese.panel.reimburseAll'), formatMoney(sum(lines, (x) => x.status === 'approved' && !x.vip_advance))],
    ['invoice', t('spese.panel.invoice'), formatMoney(sum(lines, (x) => x.status === 'approved' && x.vip_advance))],
    ['pending', t('spese.panel.pending'), String(list.filter((r) => r.status === 'sent').length)],
  ];
  const current = list.find((r) => r.id === open) ?? null;
  const link = (f: () => void) => (e: MouseEvent) => {
    e.preventDefault();
    f();
  };

  const tab = params.get('tab') === 'archivio' ? 'archivio' : 'note';
  const tabs = (
    <div className="seg" role="tablist">
      {(['note', 'archivio'] as const).map((k) => (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={tab === k}
          className={tab === k ? 'on' : ''}
          onClick={() => router.replace(k === 'archivio' ? '/spese?tab=archivio' : `/spese?month=${month}`)}
        >
          {t(k === 'archivio' ? 'spese.archive.tab' : 'spese.archive.tabNotes')}
        </button>
      ))}
    </div>
  );
  if (tab === 'archivio')
    return (
      <>
        <PageHead title={t('admin.nav.spese')} />
        {tabs}
        <Archivio />
      </>
    );

  return (
    <>
      <PageHead title={t('admin.nav.spese')} />
      {tabs}
      <div className="toolbar">
        <strong>{t('spese.panel.title', { mese: monthLabel(month) })}</strong>
        <label className="field-inline">
          <span>{t('spese.panel.month')}</span>
          <input type="month" value={month} aria-label={t('spese.panel.month')} onChange={(e) => e.target.value && router.replace(`/spese?month=${e.target.value}`)} />
        </label>
        <button type="button" className="btn btn-warn" disabled={busy} onClick={() => void nudge(null)}>
          {t('spese.decide.nudgeAll')}
        </button>
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void doExport('xlsx')}>
          {t('admin.report.xlsx')}
        </button>
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void doExport('pdf')}>
          {t('admin.report.pdf')}
        </button>
      </div>
      {toast ? (
        <div className="notice" role="status">
          {toast}
        </div>
      ) : null}
      {error ? <LoadError onRetry={() => void reload()} /> : null}
      {msg ? (
        <p role="alert" className="error">
          {msg}
        </p>
      ) : null}
      <div className="tiles">
        {tiles.map(([k, label, v]) => (
          <div key={k} className="tile" data-testid={TID.statTile(k)}>
            <span className="tile-label">{label}</span>
            <strong className="tile-value">{v}</strong>
          </div>
        ))}
      </div>
      {rows ? (
        list.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('spese.panel.operator')}</th>
                  <th>{t('spese.panel.status')}</th>
                  <th>{t('spese.panel.count')}</th>
                  <th>{t('spese.panel.total')}</th>
                  <th>{t('spese.panel.invoice')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.map((r) => {
                  const mine = r.profile_id === me && otherAdmin;
                  return (
                    <tr key={r.id}>
                      <td>{r.person?.full_name}</td>
                      <td>
                        <span className={`chip ${CHIP[r.status]}`}>{t(`spese.status.${r.status}`)}</span>
                      </td>
                      <td>{r.expenses.length}</td>
                      <td>{formatMoney(sum(r.expenses))}</td>
                      <td>{formatMoney(sum(r.expenses, (x) => x.vip_advance))}</td>
                      <td>
                        {r.status === 'draft' ? (
                          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void nudge(r.id)}>
                            {t('spese.decide.nudge')}
                          </button>
                        ) : (
                          <a href="#" onClick={link(() => setOpen(r.id))}>
                            {t(r.status === 'sent' && !mine ? 'spese.decide.open' : 'spese.decide.openRead')}
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">{t('spese.panel.none')}</p>
        )
      ) : null}
      {current ? (
        <Decision
          report={current}
          readOnly={current.status !== 'sent' || (current.profile_id === me && otherAdmin)}
          mine={current.profile_id === me && otherAdmin}
          onClose={() => setOpen(null)}
          onDone={() => {
            setOpen(null);
            void reload();
          }}
        />
      ) : null}
    </>
  );
}

function Receipt({ line, month }: { line: Line; month: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const label = t('spese.decide.receipt', { categoria: t(`expenseCategory.${line.category}`) });
  useEffect(() => {
    if (line.receipt_deleted_at) return;
    void supabase()
      .storage.from('receipts')
      .createSignedUrl(line.receipt_path, 600)
      .then(({ data }) => setUrl(data?.signedUrl ?? null));
  }, [line.receipt_path, line.receipt_deleted_at]);
  if (line.receipt_deleted_at) return <p className="muted">{t('spese.decide.archived', { mese: monthLabel(month.slice(0, 7)) })}</p>;
  return url ? (
    <a href={url} target="_blank" rel="noreferrer">
      <img src={url} alt={label} className="receipt-thumb" />
    </a>
  ) : null;
}

function Decision({ report, readOnly, mine, onClose, onDone }: { report: Report; readOnly: boolean; mine: boolean; onClose(): void; onDone(): void }) {
  const { requireAal2 } = useAuth();
  // R-75: tutte spuntate di default
  const [on, setOn] = useState<Set<string>>(() => new Set(report.expenses.map((x) => x.id)));
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sel = report.expenses.filter((x) => on.has(x.id));

  async function decide(approve: boolean) {
    setErr(null);
    if (!approve && !reason.trim()) return setErr(errorText('REASON_REQUIRED'));
    if (!(await requireAal2())) return;
    setBusy(true);
    const { error } = await supabase().rpc('decide_expense_report', {
      p_report_id: report.id,
      p_approve: approve,
      p_approved_expense_ids: approve ? [...on] : null,
      p_reason: approve ? null : reason.trim(),
    });
    setBusy(false);
    if (error) return setErr(errorText(error.message));
    onDone();
  }

  return (
    <Modal title={t('spese.decide.card', { nome: report.person?.full_name ?? '' })} onClose={onClose}>
      <div className="split">
        <div className="form">
          <ul className="plain-list">
            {report.expenses.map((x) => {
              const cat = t(`expenseCategory.${x.category}`);
              const meta = { progetto: x.project?.code_name ?? '', giorno: formatLocalDate(x.spent_on) };
              return (
                <li key={x.id} className="list-row">
                  {readOnly ? null : (
                    <input
                      type="checkbox"
                      aria-label={`${cat} ${formatMoney(x.amount_cents)}`}
                      checked={on.has(x.id)}
                      onChange={(e) => {
                        const n = new Set(on);
                        if (e.target.checked) n.add(x.id);
                        else n.delete(x.id);
                        setOn(n);
                      }}
                    />
                  )}
                  <div>
                    <div>
                      {cat} · <strong>{formatMoney(x.amount_cents)}</strong>
                      {readOnly && x.status !== 'sent' ? <span className={`chip ${CHIP[x.status]}`}>{t(`spese.status.${x.status}`)}</span> : null}
                    </div>
                    <div className="muted">{t(x.vip_advance ? 'spese.decide.rowMetaVip' : 'spese.decide.rowMeta', meta)}</div>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="tiles">
            <div className="tile">
              <span className="tile-label">{t('spese.decide.selected')}</span>
              <strong className="tile-value">{formatMoney(sum(sel))}</strong>
            </div>
            <div className="tile">
              <span className="tile-label">{t('spese.decide.reimburse')}</span>
              <strong className="tile-value">{formatMoney(sum(sel, (x) => !x.vip_advance))}</strong>
            </div>
            <div className="tile">
              <span className="tile-label">{t('spese.decide.invoice')}</span>
              <strong className="tile-value">{formatMoney(sum(sel, (x) => x.vip_advance))}</strong>
            </div>
          </div>
          {mine && report.status === 'sent' ? <p className="warn">{t('spese.decide.needOther')}</p> : null}
          {readOnly ? null : (
            <>
              <label className="field">
                <span>{t('spese.decide.reason')}</span>
                <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} aria-label={t('spese.decide.reason')} />
              </label>
              <p className="muted">{t('spese.decide.hint')}</p>
              {err ? (
                <p role="alert" className="error">
                  {err}
                </p>
              ) : null}
              <div className="toolbar">
                <button type="button" className="btn btn-primary" disabled={busy || !on.size} onClick={() => void decide(true)}>
                  {t('spese.decide.approve', { n: on.size })}
                </button>
                <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void decide(false)}>
                  {t('spese.decide.reject')}
                </button>
              </div>
            </>
          )}
        </div>
        <div className="receipts">
          {report.expenses.map((x) => (
            <Receipt key={x.id} line={x} month={report.period_month} />
          ))}
        </div>
      </div>
    </Modal>
  );
}
