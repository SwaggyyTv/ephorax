'use client';
// A-08 Ferie (09): tabella Operatore, Periodo, Nota, Turni in quei giorni, Stato (anche "Annullata" con chi e il
// motivo); Approva / Rifiuta per le richieste in attesa (decide_leave, R-51), non sulle proprie se c'è un altro admin
// ("Serve un altro admin", D-17); Annulla sulle approvate non ancora finite → modale con Motivo obbligatorio
// (revoke_leave, R-52, D-16). Filtro In attesa / Approvate / Tutte. T-20, TC-89, TC-350.
import { errorText, t } from '@ephorax/shared';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../auth';
import { PageHead } from '../Shell';
import { supabase } from '../supabase';
import { LoadError } from '../ui/LoadError';
import { Modal } from '../ui/Modal';

type Status = 'pending' | 'approved' | 'rejected' | 'cancelled';
type Filter = 'pending' | 'approved' | 'all';
interface Row {
  id: string;
  profile_id: string;
  start_date: string;
  end_date: string;
  note: string | null;
  status: Status;
  cancel_reason: string | null;
  person: { full_name: string } | null;
  canceller: { full_name: string } | null;
}

const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const romeDay = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
const CHIP: Record<Status, string> = { pending: 'chip-warn', approved: 'chip-ok', rejected: 'chip-muted', cancelled: 'chip-muted' };

export function Ferie() {
  const { phase, requireAal2 } = useAuth();
  const profile = phase.kind === 'ready' ? phase.profile : null;
  const [rows, setRows] = useState<Row[] | null>(null);
  const [shifts, setShifts] = useState<Record<string, number>>({});
  const [otherAdmin, setOtherAdmin] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');
  const [error, setError] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<Row | null>(null);

  const reload = useCallback(async () => {
    const sb = supabase();
    const [l, a, ad] = await Promise.all([
      sb
        .from('leave_requests')
        .select(
          'id, profile_id, start_date, end_date, note, status, cancel_reason, person:profiles!leave_requests_profile_id_fkey(full_name), canceller:profiles!leave_requests_cancelled_by_fkey(full_name)',
        )
        .order('start_date', { ascending: false }),
      sb.from('shift_assignments').select('profile_id, shift:shifts!inner(starts_at, deleted_at)').is('shift.deleted_at', null),
      sb.from('profiles').select('id').eq('system_role', 'admin').eq('active', true),
    ]);
    if (l.error || a.error || ad.error) return setError(true);
    const list = l.data as unknown as Row[];
    const assigns = a.data as unknown as { profile_id: string; shift: { starts_at: string } }[];
    const n: Record<string, number> = {};
    for (const r of list) {
      n[r.id] = assigns.filter((x) => x.profile_id === r.profile_id && romeDay(x.shift.starts_at) >= r.start_date && romeDay(x.shift.starts_at) <= r.end_date).length;
    }
    setRows(list);
    setShifts(n);
    setOtherAdmin((ad.data as { id: string }[]).some((x) => x.id !== profile?.id));
    setError(false);
  }, [profile?.id]);
  useEffect(() => {
    void reload();
  }, [reload]);

  async function decide(r: Row, approve: boolean) {
    if (!(await requireAal2())) return;
    setMsg(null);
    const { error: e } = await supabase().rpc('decide_leave', { p_leave_id: r.id, p_approve: approve });
    if (e) setMsg(errorText(e.message));
    await reload();
  }

  const today = romeDay(new Date().toISOString());
  const shown = (rows ?? []).filter((r) => filter === 'all' || r.status === filter);
  return (
    <>
      <PageHead title={t('admin.nav.ferie')} />
      <div className="seg" role="radiogroup">
        {(['pending', 'approved', 'all'] as Filter[]).map((f) => (
          <button key={f} type="button" role="radio" aria-checked={filter === f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
            {t(`admin.ferie.filter.${f}`)}
          </button>
        ))}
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
                  <th>{t('admin.ferie.operator')}</th>
                  <th>{t('admin.ferie.period')}</th>
                  <th>{t('admin.ferie.note')}</th>
                  <th>{t('admin.ferie.shifts')}</th>
                  <th>{t('admin.ferie.status')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const mine = r.profile_id === profile?.id;
                  return (
                    <tr key={r.id}>
                      <td>{r.person?.full_name}</td>
                      <td>{`${dm(r.start_date)} - ${dm(r.end_date)}`}</td>
                      <td>{r.note}</td>
                      <td>{shifts[r.id] ? t('leave.shifts', { n: shifts[r.id] ?? 0 }) : '—'}</td>
                      <td>
                        <span className={`chip ${CHIP[r.status]}`}>{t(`admin.ferie.st.${r.status}`)}</span>
                        {r.status === 'cancelled' && r.cancel_reason ? (
                          <div className="muted">{t('admin.ferie.cancelledBy', { admin: r.canceller?.full_name ?? '', motivo: r.cancel_reason })}</div>
                        ) : null}
                      </td>
                      <td>
                        {r.status === 'pending' ? (
                          mine && otherAdmin ? (
                            <span className="muted">{t('admin.ferie.needOther')}</span>
                          ) : (
                            <>
                              <button type="button" className="btn btn-primary" onClick={() => void decide(r, true)}>
                                {t('admin.ferie.approve')}
                              </button>{' '}
                              <button type="button" className="btn btn-secondary" onClick={() => void decide(r, false)}>
                                {t('admin.ferie.reject')}
                              </button>
                            </>
                          )
                        ) : null}
                        {r.status === 'approved' && r.end_date >= today && !(mine && otherAdmin) ? (
                          <button type="button" className="btn btn-danger" onClick={() => setRevoking(r)}>
                            {t('admin.ferie.revoke')}
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">{t('admin.ferie.none')}</p>
        )
      ) : null}
      {revoking ? (
        <Revoke
          row={revoking}
          onClose={() => setRevoking(null)}
          onDone={() => {
            setRevoking(null);
            void reload();
          }}
        />
      ) : null}
    </>
  );
}

function Revoke({ row, onClose, onDone }: { row: Row; onClose(): void; onDone(): void }) {
  const { requireAal2 } = useAuth();
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    // R-52: motivo obbligatorio, almeno 5 caratteri (anche il server lo controlla: REASON_REQUIRED)
    if (reason.trim().length < 5) return setErr(errorText('REASON_REQUIRED'));
    if (!(await requireAal2())) return;
    const { error } = await supabase().rpc('revoke_leave', { p_leave_id: row.id, p_reason: reason.trim() });
    if (error) return setErr(errorText(error.message));
    onDone();
  }
  return (
    <Modal title={t('admin.ferie.revokeTitle')} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="form">
        <p>{t('admin.ferie.revokeText', { nome: row.person?.full_name ?? '', dal: dm(row.start_date), al: dm(row.end_date) })}</p>
        <label className="field">
          <span>{t('admin.ferie.reason')}</span>
          <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} aria-label={t('admin.ferie.reason')} />
        </label>
        {err ? (
          <p role="alert" className="error">
            {err}
          </p>
        ) : null}
        <button type="submit" className="btn btn-danger">
          {t('admin.ferie.revokeGo')}
        </button>
      </form>
    </Modal>
  );
}
