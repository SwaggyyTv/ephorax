'use client';
// A-04 Editor turno (09; campi e regole di 08 M-24). Avvisi ricalcolati con conflicts() locale a ogni modifica (R-11);
// al salvataggio decide il server (save_shift). Con avvisi: conferma "Salvare con {n} avvisi? Verrà registrato che hai
// forzato."; STALE: "Il turno è stato modificato da {nome}. Ricarica per vedere le modifiche." con Ricarica. T-14, TC-81, TC-307.
import {
  addLocalDays,
  conflicts,
  countConflicts,
  defaultDogFor,
  errorText,
  formatRome,
  romeToUtc,
  shiftDay,
  t,
  type Conflict,
} from '@ephorax/shared';
import { useMemo, useState } from 'react';
import { useAuth } from '../auth';
import { NewProjectModal } from '../impostazioni/Progetti';
import { Modal } from '../ui/Modal';
import { lastEditor, RpcError, saveShift, deleteShift, type CalendarData, type Shift } from './data';

export interface Draft {
  id: string | null;
  updated_at: string | null;
  project_id: string;
  day: string;
  start: string;
  end: string;
  open: boolean;
  k9: boolean;
  notes: string;
  people: { profile_id: string; dog_id: string | null; tl: boolean }[];
}

const hm = (iso: string) => formatRome(new Date(iso), 'HH:mm');

export function draftOf(s: Shift): Draft {
  return {
    id: s.id,
    updated_at: s.updated_at,
    project_id: s.project_id,
    day: shiftDay(new Date(s.starts_at)),
    start: hm(s.starts_at),
    end: hm(s.ends_at),
    open: s.is_open_ended,
    k9: s.requires_k9,
    notes: s.notes ?? '',
    people: s.assignments.map((a) => ({ profile_id: a.profile_id, dog_id: a.dog_id, tl: a.is_team_leader })),
  };
}

export function conflictsOf(d: Draft, data: CalendarData): Conflict[] {
  const { s, e } = timesOf(d);
  return conflicts(
    {
      ...(d.id ? { id: d.id } : {}),
      projectId: d.project_id,
      startsAt: s,
      endsAt: e,
      requiresK9: d.k9,
      assignments: d.people.map((p) => ({ profileId: p.profile_id, dogId: p.dog_id })),
    },
    data.ctx,
  );
}

/** Inizio e fine in UTC: fine ≤ inizio = giorno dopo (M-24). */
export function timesOf(d: Pick<Draft, 'day' | 'start' | 'end'>): { s: Date; e: Date } {
  const s = romeToUtc(d.day, d.start);
  let e = romeToUtc(d.day, d.end);
  if (e <= s) e = romeToUtc(addLocalDays(d.day, 1), d.end);
  return { s, e };
}

export function Editor({
  data,
  initial,
  onClose,
  onSaved,
  onReload,
  onProjectsChanged,
}: {
  data: CalendarData;
  initial: Draft;
  onClose(): void;
  onSaved(id: string): void;
  onReload(id: string): Promise<Draft | null>;
  /** Ricarica i dati del calendario dopo un progetto nuovo creato da qui. */
  onProjectsChanged(): Promise<unknown>;
}) {
  const { requireAal2 } = useAuth();
  const [d, setD] = useState<Draft>(initial);
  const [confirmN, setConfirmN] = useState<number | null>(null);
  const [removing, setRemoving] = useState(false);
  const [stale, setStale] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const [newProject, setNewProject] = useState(false);

  const people = data.people.filter((p) => p.active && p.works_shifts);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(d.day) && /^\d{2}:\d{2}$/.test(d.start) && /^\d{2}:\d{2}$/.test(d.end);
  const list: Conflict[] = useMemo(() => (valid && d.project_id ? conflictsOf(d, data) : []), [d, data, valid]);
  // in modifica contano solo gli avvisi nuovi: quelli che il turno aveva già erano stati accettati (D-45, come save_shift)
  const before = useMemo(() => (initial.id ? conflictsOf(initial, data) : []), [initial, data]);
  const n = countConflicts(
    list.filter((c) => !before.some((b) => b.code === c.code && b.profileId === c.profileId && b.text === c.text)),
  );

  function toggle(pid: string, on: boolean) {
    const person = data.people.find((p) => p.id === pid)!;
    const own = data.dogs.find((g) => g.ownership === 'personal' && g.owner_id === pid && g.active)?.id ?? null;
    setD((x) => ({
      ...x,
      people: on
        ? [
            ...x.people,
            {
              profile_id: pid,
              dog_id: person.is_k9 ? defaultDogFor({ id: pid, personalDogId: own }, { requiresK9: x.k9 }) : null,
              tl: x.people.length === 0,
            },
          ]
        : x.people.filter((p) => p.profile_id !== pid),
    }));
  }
  const patch = (pid: string, p: Partial<Draft['people'][number]>) =>
    setD((x) => ({
      ...x,
      people: x.people.map((y) => (y.profile_id === pid ? { ...y, ...p } : p.tl ? { ...y, tl: false } : y)),
    }));

  async function save(force: boolean) {
    setErr(null);
    setStale(null);
    if (!valid) return setErr(errorText('VALIDATION'));
    if (!(await requireAal2())) return;
    const { s, e } = timesOf(d);
    setBusy(true);
    try {
      const r = await saveShift(
        {
          shift_id: d.id,
          updated_at: d.updated_at,
          project_id: d.project_id,
          starts_at: s.toISOString(),
          ends_at: e.toISOString(),
          is_open_ended: d.open,
          requires_k9: d.k9,
          notes: d.notes.trim() || null,
          assignments: d.people.map((p) => ({ profile_id: p.profile_id, dog_id: p.dog_id, is_team_leader: p.tl })),
        },
        force,
      );
      setConfirmN(null);
      onSaved(r.shift_id);
    } catch (x) {
      setConfirmN(null);
      if (x instanceof RpcError && x.code === 'CONFLICTS') {
        const w = ((x.detail as { warnings?: Conflict[] } | null)?.warnings ?? []).filter(
          (c) => c.level === 'warning',
        ).length;
        setConfirmN(w || n || 1);
      } else if (x instanceof RpcError && x.code === 'STALE' && d.id) {
        setStale((await lastEditor(d.id)) ?? t('admin.calendario.editor.someone'));
      } else setErr(errorText(x instanceof RpcError ? x.code : 'INTERNAL'));
    } finally {
      setBusy(false);
    }
  }

  async function reload() {
    if (!d.id) return;
    const fresh = await onReload(d.id);
    setStale(null);
    if (fresh) setD(fresh);
  }

  async function remove() {
    if (!d.id || !(await requireAal2())) return;
    try {
      await deleteShift(d.id);
      setRemoving(false);
      onSaved(d.id);
    } catch (x) {
      setRemoving(false);
      setErr(errorText(x instanceof RpcError ? x.code : 'INTERNAL'));
    }
  }

  const title = d.id ? t('admin.calendario.editor.edit') : t('admin.calendario.editor.new');
  const shiftWarn = list.filter((c) => c.profileId === null);
  return (
    <section className="side-panel editor" role="region" aria-label={title}>
      <div className="panel-head">
        <h2 className="panel-title">{title}</h2>
        <button className="btn btn-link" type="button" onClick={onClose}>
          {t('admin.calendario.editor.close')}
        </button>
      </div>
      {/* senza progetti il turno non si può salvare: si dice dove crearli */}
      {!data.projects.some((p) => p.active) ? (
        <p className="notice" role="alert">
          {t('admin.calendario.editor.noProjects')}
        </p>
      ) : null}
      <label className="field">
        {t('admin.calendario.editor.project')}
        <span className="field-row">
          <select value={d.project_id} onChange={(e) => set({ project_id: e.target.value })}>
            {data.projects
              .filter((p) => p.active || p.id === d.project_id)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code_name}
                </option>
              ))}
          </select>
          {/* il progetto si crea anche da qui, senza lasciare il turno a metà */}
          <button className="btn btn-secondary" type="button" onClick={() => setNewProject(true)}>
            {t('admin.calendario.editor.newProject')}
          </button>
        </span>
      </label>
      {newProject ? (
        <NewProjectModal
          onClose={() => setNewProject(false)}
          onSaved={(id) => {
            setNewProject(false);
            void onProjectsChanged().then(() => set({ project_id: id }));
          }}
        />
      ) : null}
      <label className="field">
        {t('admin.calendario.editor.day')}
        <input type="date" value={d.day} onChange={(e) => set({ day: e.target.value })} />
      </label>
      <div className="field-row">
        <label className="field">
          {t('admin.calendario.editor.start')}
          <input type="time" value={d.start} onChange={(e) => set({ start: e.target.value })} />
        </label>
        <label className="field">
          {t('admin.calendario.editor.end')}
          <input type="time" value={d.end} onChange={(e) => set({ end: e.target.value })} />
        </label>
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={d.open}
          onChange={(e) => set({ open: e.target.checked })}
          aria-describedby="open-hint"
        />
        {t('admin.calendario.editor.open')}
      </label>
      {/* seconda frase fuori dall'etichetta: "fine" non deve dare il nome al campo Fine */}
      <div id="open-hint" className="muted hint">
        {t('admin.calendario.editor.openHint')}
      </div>
      <label className="check">
        <input type="checkbox" checked={d.k9} onChange={(e) => set({ k9: e.target.checked })} />
        {t('admin.calendario.editor.k9')}
      </label>
      {shiftWarn.map((c) => (
        <div key={c.code} className="conflict warn">
          <b>!</b> {c.text}
        </div>
      ))}
      <label className="field">
        {t('admin.calendario.editor.notes')}
        <input
          value={d.notes}
          placeholder={t('admin.calendario.editor.notesPlaceholder')}
          onChange={(e) => set({ notes: e.target.value })}
          maxLength={1000}
        />
      </label>
      <div className="lbl">{t('admin.calendario.editor.operators')}</div>
      <div className="people">
        {people.map((p) => {
          const sel = d.people.find((x) => x.profile_id === p.id);
          const mine = list.filter((c) => c.profileId === p.id);
          const dogs = data.dogs.filter((g) => g.active && (g.ownership === 'pool' || g.owner_id === p.id));
          return (
            <div key={p.id} role="group" aria-label={p.full_name} className={sel ? 'person on' : 'person'}>
              <label className="check">
                <input type="checkbox" checked={!!sel} onChange={(e) => toggle(p.id, e.target.checked)} />
                {p.full_name}
              </label>
              {sel ? (
                <div className="person-opts">
                  <label className="check">
                    <input type="radio" name="tl" checked={sel.tl} onChange={() => patch(p.id, { tl: true })} />
                    {t('admin.calendario.editor.teamLeader')}
                  </label>
                  {p.is_k9 ? (
                    <label className="field field-inline">
                      {t('admin.calendario.editor.dog')}
                      <select
                        value={sel.dog_id ?? ''}
                        onChange={(e) => patch(p.id, { dog_id: e.target.value || null })}
                      >
                        <option value="">{t('admin.calendario.editor.noDog')}</option>
                        {dogs.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.ownership === 'personal'
                              ? t('admin.calendario.editor.personalDog', { name: g.name })
                              : g.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                </div>
              ) : null}
              {mine.map((c, i) => (
                <div key={i} className={c.level === 'info' ? 'conflict info' : 'conflict warn'}>
                  <b>{c.level === 'info' ? 'i' : '!'}</b> {c.text}
                </div>
              ))}
            </div>
          );
        })}
      </div>
      <div className={n ? 'ed-sum warn' : 'ed-sum ok'}>
        {n ? t('admin.calendario.editor.warn', { n }) : t('admin.calendario.editor.ok')}
      </div>
      {stale ? (
        <div className="warn" role="alert">
          {t('admin.calendario.editor.stale', { nome: stale })}{' '}
          <button className="btn btn-secondary" type="button" onClick={() => void reload()}>
            {t('admin.calendario.editor.reload')}
          </button>
        </div>
      ) : null}
      {err ? (
        <div className="error" role="alert">
          {err}
        </div>
      ) : null}
      <div className="modal-actions">
        <button
          className={n ? 'btn btn-warn' : 'btn btn-primary'}
          type="button"
          disabled={busy}
          onClick={() => (n ? setConfirmN(n) : void save(false))}
        >
          {n ? t('admin.calendario.editor.saveAnyway', { n }) : t('admin.calendario.editor.save')}
        </button>
        {d.id ? (
          <button className="btn btn-danger" type="button" onClick={() => setRemoving(true)}>
            {t('admin.calendario.editor.remove')}
          </button>
        ) : null}
      </div>
      {confirmN !== null ? (
        <Modal title={t('admin.calendario.editor.forceTitle')} onClose={() => setConfirmN(null)}>
          <p>{t('admin.calendario.editor.forceText', { n: confirmN })}</p>
          <div className="modal-actions">
            <button className="btn btn-secondary" type="button" onClick={() => setConfirmN(null)}>
              {t('common.cancel')}
            </button>
            <button className="btn btn-warn" type="button" disabled={busy} onClick={() => void save(true)}>
              {t('admin.calendario.editor.forceOk')}
            </button>
          </div>
        </Modal>
      ) : null}
      {removing ? (
        <Modal title={t('admin.calendario.editor.remove')} onClose={() => setRemoving(false)}>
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
