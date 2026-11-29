'use client';
// A-03 Dettaglio turno (09): stato, progetto, orari, luogo, chip, persone con entrata, note, report del TL,
// Transizioni (cronologia R-90 da shift_history), Modifica e Rimuovi con conferma. T-14, TC-82.
import { countConflicts, errorText, formatDuration, formatRome, t, TID } from '@ephorax/shared';
import { useEffect, useState } from 'react';
import { useAuth } from '../auth';
import { Modal } from '../ui/Modal';
import { deleteShift, loadEntries, loadHistory, RpcError, type CalendarData, type HistoryRow, type Shift } from './data';
import { conflictsOf, draftOf } from './Editor';

const hm = (iso: string) => formatRome(new Date(iso), 'HH:mm');
const weekday = (iso: string) => {
  const w = formatRome(new Date(iso), 'EEEE');
  return w.charAt(0).toUpperCase() + w.slice(1);
};

export function ShiftPanel({ data, shift, onClose, onEdit, onRemoved }: { data: CalendarData; shift: Shift; onClose(): void; onEdit(): void; onRemoved(): void }) {
  const { requireAal2 } = useAuth();
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [entries, setEntries] = useState<{ profile_id: string; clock_in_at: string; out_of_zone: boolean }[]>([]);
  const [removing, setRemoving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void loadHistory(shift.id).then((h) => live && setHistory(h), () => live && setHistory([]));
    void loadEntries(shift.id).then((e) => live && setEntries(e), () => live && setEntries([]));
    return () => {
      live = false;
    };
  }, [shift.id, shift.updated_at]);

  const project = data.projects.find((p) => p.id === shift.project_id);
  const n = countConflicts(conflictsOf(draftOf(shift), data));
  const status = shift.service_status === 'open' ? 'running' : shift.service_status === 'closed' ? 'done' : 'planned';
  const nextDay = formatRome(new Date(shift.starts_at), 'yyyy-MM-dd') !== formatRome(new Date(new Date(shift.ends_at).getTime() - 1), 'yyyy-MM-dd');
  const durMin = Math.round((Date.parse(shift.ends_at) - Date.parse(shift.starts_at)) / 60000);
  const name = (id: string) => data.people.find((p) => p.id === id)?.full_name ?? '';
  const dog = (id: string | null) => (id ? (data.dogs.find((g) => g.id === id)?.name ?? '') : '');

  async function remove() {
    if (!(await requireAal2())) return;
    try {
      await deleteShift(shift.id);
      setRemoving(false);
      onRemoved();
    } catch (x) {
      setRemoving(false);
      setErr(errorText(x instanceof RpcError ? x.code : 'INTERNAL'));
    }
  }

  return (
    <section className="side-panel" data-testid={TID.shiftPanel} aria-label={project?.code_name}>
      <div className="panel-head">
        <span className={`status status-${status}`}>{t(`admin.calendario.status.${status}`)}</span>
        <button className="btn btn-link" type="button" onClick={onClose}>
          {t('admin.calendario.editor.close')}
        </button>
      </div>
      <h2 className="shift-title">{project?.code_name}</h2>
      <div className="mono">
        {weekday(shift.starts_at)} · {hm(shift.starts_at)} → {shift.is_open_ended ? t('admin.calendario.openEnd') : hm(shift.ends_at)}
        {!shift.is_open_ended && nextDay ? ` ${t('admin.calendario.nextDay')}` : ''}
      </div>
      <div className="muted">
        {t('admin.calendario.zone', { place: shift.override_location_name ?? project?.location_name ?? '', r: shift.override_radius_m ?? project?.radius_m ?? 0 })}
      </div>
      <div className="chips">
        <span className="chip">{shift.kind === 'training' ? t('admin.calendario.chips.training') : t('admin.calendario.chips.operational')}</span>
        {shift.is_open_ended ? <span className="chip chip-accent">{t('admin.calendario.chips.open', { h: formatDuration(durMin) })}</span> : null}
        {shift.requires_k9 ? <span className="chip chip-k9">{t('admin.calendario.chips.k9')}</span> : null}
        {n ? <span className="chip chip-warn">{t('admin.calendario.warnings', { n })}</span> : <span className="chip chip-ok">{t('admin.calendario.noWarnings')}</span>}
      </div>
      <div className="lbl">{t('admin.calendario.people')}</div>
      <ul className="plain-list">
        {shift.assignments.map((a) => {
          const e = entries.find((x) => x.profile_id === a.profile_id);
          return (
            <li key={a.profile_id} className="person-row">
              <span>
                <b>{name(a.profile_id)}</b>
                {a.is_team_leader ? ` · ${t('admin.calendario.tl')}` : ''}
                {a.dog_id ? ` · ${dog(a.dog_id)}` : ''}
              </span>
              <span className={e?.out_of_zone ? 'warn-text' : 'muted'}>
                {e ? t('admin.calendario.inAt', { time: hm(e.clock_in_at) }) + (e.out_of_zone ? ` · ${t('admin.calendario.outZone')}` : '') : t('admin.calendario.notYet')}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="lbl">{t('admin.calendario.notes')}</div>
      <div>{shift.notes || t('admin.calendario.noNotes')}</div>
      {shift.tl_report_notes ? (
        <>
          <div className="lbl">{t('admin.calendario.tlReport')}</div>
          <div>{shift.tl_report_notes}</div>
        </>
      ) : null}
      <div className="lbl">{t('admin.calendario.transitions')}</div>
      <ul className="plain-list history">
        {history
          .filter((h) => h.text)
          .map((h, i) => (
            <li key={i}>
              <time className="mono" dateTime={h.at}>
                {formatRome(new Date(h.at), 'EEE HH:mm')}
              </time>{' '}
              {h.text}
            </li>
          ))}
      </ul>
      {err ? (
        <div className="error" role="alert">
          {err}
        </div>
      ) : null}
      <div className="modal-actions">
        <button className="btn btn-primary" type="button" onClick={onEdit}>
          {t('admin.calendario.edit')}
        </button>
        <button className="btn btn-danger" type="button" onClick={() => setRemoving(true)}>
          {t('admin.calendario.remove')}
        </button>
      </div>
      {removing ? (
        <Modal title={t('admin.calendario.remove')} onClose={() => setRemoving(false)}>
          <p>{t('admin.calendario.removeConfirm')}</p>
          <div className="modal-actions">
            <button className="btn btn-secondary" type="button" onClick={() => setRemoving(false)}>
              {t('common.cancel')}
            </button>
            <button className="btn btn-danger" type="button" onClick={() => void remove()}>
              {t('admin.calendario.remove')}
            </button>
          </div>
        </Modal>
      ) : null}
    </section>
  );
}
