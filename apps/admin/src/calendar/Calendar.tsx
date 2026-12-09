'use client';
// A-02 Calendario (09): intestazione con settimana, vista Per operatore / Settimana, ‹ Oggi ›, chip avvisi, Nuovo turno,
// legenda; pannello a destra con notifiche, dettaglio (A-03) o editor (A-04). Scorciatoie N, ←, →, T, Esc (09 Struttura
// comune). Settimana: 28 px per ora, aperta sulle 05:00, corsie di layoutDay, turni oltre la mezzanotte "→" / "↳".
// T-14, TC-81, TC-82, TC-304, TC-305, TC-307.
import { addLocalDays, countConflicts, formatRome, mondayOf, romeToUtc, shiftDay, t, TID, type Conflict } from '@ephorax/shared';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useAuth } from '../auth';
import { PageHead } from '../Shell';
import { supabase } from '../supabase';
import { LoadError } from '../ui/LoadError';
import { loadCalendar, type CalendarData, type Shift } from './data';
import { conflictsOf, draftOf, Editor, type Draft } from './Editor';
import { layoutDay } from './layout';
import { ShiftPanel } from './ShiftPanel';

const HOUR = 28;
const OPEN_AT = 5;
const MONTHS = (d: string) => formatRome(romeToUtc(d, '12:00'), 'LLLL');

/** "23 - 29 novembre 2026", "30 novembre - 6 dicembre 2026" (A-02). */
export function weekLabel(monday: string): string {
  const sun = addLocalDays(monday, 6);
  const [y1, , d1] = monday.split('-').map(Number);
  const [y2, , d2] = sun.split('-').map(Number);
  if (y1 !== y2) return `${d1} ${MONTHS(monday)} ${y1} - ${d2} ${MONTHS(sun)} ${y2}`;
  if (MONTHS(monday) !== MONTHS(sun)) return `${d1} ${MONTHS(monday)} - ${d2} ${MONTHS(sun)} ${y2}`;
  return `${d1} - ${d2} ${MONTHS(sun)} ${y2}`;
}

const hm = (iso: string) => formatRome(new Date(iso), 'HH:mm');
const dayHead = (d: string) => formatRome(romeToUtc(d, '12:00'), 'EEE d');
const colorVars = (c: string, selected = false) =>
  selected ? { background: `var(--project-${c}-solid)`, color: 'var(--on-ink)' } : { background: `var(--project-${c}-bg)`, color: `var(--project-${c}-text)` };

type Side = { kind: 'none' } | { kind: 'shift'; id: string } | { kind: 'editor'; draft: Draft; key: number };

export function Calendar() {
  const router = useRouter();
  const params = useSearchParams();
  const { phase } = useAuth();
  const me = phase.kind === 'ready' ? phase.profile.id : null;
  const view = params.get('vista') === 'settimana' ? 'week' : 'ops';
  const today = shiftDay(new Date());
  // ?data=yyyy-mm-dd apre la settimana di quel giorno (link da altre pagine, TC-87)
  const at = params.get('data');
  const [monday, setMonday] = useState(() => mondayOf(at && /^\d{4}-\d{2}-\d{2}$/.test(at) ? at : today));
  const [data, setData] = useState<CalendarData | null>(null);
  const [error, setError] = useState(false);
  const [side, setSide] = useState<Side>({ kind: 'none' });
  const [notifs, setNotifs] = useState<{ kind: string; created_at: string }[]>([]);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addLocalDays(monday, i)), [monday]);

  const reload = useCallback(async () => {
    try {
      const d = await loadCalendar(monday);
      setData(d);
      setError(false);
      return d;
    } catch {
      setError(true);
      return null;
    }
  }, [monday]);
  useEffect(() => {
    void reload();
  }, [reload]);
  useEffect(() => {
    if (!me) return;
    void supabase()
      .from('notifications')
      .select('kind, created_at')
      .eq('profile_id', me)
      .order('created_at', { ascending: false })
      .limit(6)
      .then(({ data: n }) => setNotifs((n as { kind: string; created_at: string }[] | null) ?? []));
  }, [me]);

  const setView = (v: 'ops' | 'week') => router.replace(v === 'week' ? '/calendario?vista=settimana' : '/calendario');

  const blank = useCallback(
    (day: string, start: string, end: string, people: string[] = []): Draft => ({
      id: null,
      updated_at: null,
      project_id: data?.projects.find((p) => p.active)?.id ?? '',
      day,
      start,
      end,
      open: false,
      k9: false,
      notes: '',
      people: people.map((p, i) => ({ profile_id: p, dog_id: null, tl: i === 0 })),
    }),
    [data],
  );
  const openEditor = useCallback((draft: Draft) => setSide({ kind: 'editor', draft, key: Date.now() }), []);
  // nuovo turno senza un punto preciso: oggi (o il lunedì della settimana mostrata), 05:30-16:00 (D-46, Andrea 04/12/2026)
  const newShift = useCallback(() => openEditor(blank(days.includes(today) ? today : monday, '05:30', '16:00')), [openEditor, blank, days, today, monday]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'Escape') setSide({ kind: 'none' });
      else if (e.metaKey || e.ctrlKey || e.altKey) return;
      else if (e.key === 'ArrowLeft') setMonday((m) => addLocalDays(m, -7));
      else if (e.key === 'ArrowRight') setMonday((m) => addLocalDays(m, 7));
      else if (e.key === 't' || e.key === 'T') setMonday(mondayOf(today));
      else if (e.key === 'n' || e.key === 'N') newShift();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [newShift, today]);

  // avvisi per turno (R-11): la stessa conflicts() dell'editor, sul turno salvato
  const warnings = useMemo(() => {
    const m = new Map<string, Conflict[]>();
    if (data) for (const s of data.shifts) m.set(s.id, conflictsOf(draftOf(s), data));
    return m;
  }, [data]);
  const weekShifts = useMemo(() => {
    if (!data) return [];
    const from = romeToUtc(monday, '00:00').getTime();
    const to = romeToUtc(addLocalDays(monday, 7), '00:00').getTime();
    return data.shifts.filter((s) => Date.parse(s.starts_at) < to && Date.parse(s.ends_at) > from);
  }, [data, monday]);
  const total = weekShifts.reduce((n, s) => n + countConflicts(warnings.get(s.id) ?? []), 0);
  const projectOf = (s: Shift) => data?.projects.find((p) => p.id === s.project_id);
  const selected = side.kind === 'shift' ? data?.shifts.find((s) => s.id === side.id) : undefined;

  const actions = (
    <>
      <div className="seg" role="radiogroup">
        {(['ops', 'week'] as const).map((v) => (
          <button key={v} type="button" role="radio" aria-checked={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>
            {t(v === 'ops' ? 'admin.calendario.byOperator' : 'admin.calendario.week')}
          </button>
        ))}
      </div>
      <button className="btn btn-secondary btn-icon" type="button" aria-label={t('admin.calendario.prev')} onClick={() => setMonday((m) => addLocalDays(m, -7))}>
        ‹
      </button>
      <button className="btn btn-secondary" type="button" onClick={() => setMonday(mondayOf(today))}>
        {t('admin.calendario.today')}
      </button>
      <button className="btn btn-secondary btn-icon" type="button" aria-label={t('admin.calendario.next')} onClick={() => setMonday((m) => addLocalDays(m, 7))}>
        ›
      </button>
      {total ? <span className="chip chip-warn">{t('admin.calendario.warnings', { n: total })}</span> : <span className="chip chip-ok">{t('admin.calendario.noWarnings')}</span>}
      <button className="btn btn-primary" type="button" onClick={newShift}>
        {t('admin.calendario.newShift')}
      </button>
    </>
  );

  return (
    <div className="calendar-page">
      <div className="calendar-main">
        <PageHead title={t('admin.nav.calendario')} subtitle={weekLabel(monday)} actions={actions} />
        {error ? <LoadError onRetry={() => void reload()} /> : null}
        <div className="legend">
          {data?.projects
            .filter((p) => p.active)
            .map((p) => (
              <span key={p.id} className="legend-item">
                <i className="dot" style={{ background: `var(--project-${p.color}-solid)` }} />
                {p.code_name}
              </span>
            ))}
        </div>
        {view === 'week' ? (
          <WeekView
            data={data}
            days={days}
            today={today}
            shifts={weekShifts}
            warnings={warnings}
            selectedId={side.kind === 'shift' ? side.id : null}
            colorOf={(s) => projectOf(s)?.color ?? 'blue'}
            nameOf={(s) => projectOf(s)?.code_name ?? ''}
            onPick={(id) => setSide({ kind: 'shift', id })}
            onEmpty={(day, min) => {
              const h = (x: number) => `${String(Math.floor(x / 60) % 24).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
              openEditor(blank(day, h(min), h(min + 8 * 60)));
            }}
          />
        ) : (
          <OpsView
            data={data}
            days={days}
            today={today}
            shifts={weekShifts}
            warnings={warnings}
            onPick={(id) => setSide({ kind: 'shift', id })}
            onEmpty={(pid, day) => openEditor(blank(day, '05:30', '16:00', [pid]))}
          />
        )}
      </div>
      {side.kind === 'editor' && data ? (
        <Editor
          key={side.key}
          data={data}
          initial={side.draft}
          onClose={() => setSide({ kind: 'none' })}
          onSaved={(id) => {
            void reload().then((d) => setSide(d?.shifts.some((s) => s.id === id) ? { kind: 'shift', id } : { kind: 'none' }));
          }}
          onProjectsChanged={reload}
          onReload={async (id) => {
            const d = await reload();
            const s = d?.shifts.find((x) => x.id === id);
            return s ? draftOf(s) : null;
          }}
        />
      ) : selected && data ? (
        <ShiftPanel
          data={data}
          shift={selected}
          onClose={() => setSide({ kind: 'none' })}
          onEdit={() => openEditor(draftOf(selected))}
          onRemoved={() => {
            setSide({ kind: 'none' });
            void reload();
          }}
        />
      ) : (
        <aside className="side-panel">
          <h2 className="panel-title">{t('admin.calendario.notifications')}</h2>
          {notifs.length ? (
            <ul className="plain-list">
              {notifs.map((n, i) => (
                <li key={i} className="card">
                  <div className="muted">{formatRome(new Date(n.created_at), 'EEE d MMM HH:mm')}</div>
                  {t(`notifications.${n.kind}.title`)}
                </li>
              ))}
            </ul>
          ) : (
            <div className="muted">{t('admin.calendario.noNotifications')}</div>
          )}
          <h2 className="panel-title">{t('admin.calendario.howTo')}</h2>
          <div className="muted">{t('admin.calendario.howToText')}</div>
        </aside>
      )}
    </div>
  );
}

function OpsView({
  data,
  days,
  today,
  shifts,
  warnings,
  onPick,
  onEmpty,
}: {
  data: CalendarData | null;
  days: string[];
  today: string;
  shifts: Shift[];
  warnings: Map<string, Conflict[]>;
  onPick(id: string): void;
  onEmpty(pid: string, day: string): void;
}) {
  if (!data) return null;
  const people = data.people.filter((p) => p.active);
  return (
    <div className="table-wrap">
      <table className="table cal-ops">
        <thead>
          <tr>
            <th>{t('admin.calendario.operator')}</th>
            {days.map((d) => (
              <th key={d} className={d === today ? 'today' : ''}>
                {dayHead(d)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {people.map((p) => (
            <tr key={p.id}>
              <th scope="row" className="op-name">
                {p.full_name}
                {p.is_k9 ? <span className="muted tag">{t('admin.calendario.chips.k9')}</span> : null}
                {p.system_role === 'admin' ? <span className="muted tag">{t('admin.calendario.admin')}</span> : null}
              </th>
              {days.map((d) => {
                const leave = data.leaves.some((l) => l.profile_id === p.id && l.status === 'approved' && l.start_date <= d && l.end_date >= d);
                const items = shifts.filter((s) => shiftDay(new Date(s.starts_at)) === d && s.assignments.some((a) => a.profile_id === p.id));
                return (
                  <td key={d} className="cal-cell" data-testid={TID.calendarCell(p.id, d)} onClick={() => onEmpty(p.id, d)}>
                    {leave ? <span className="shp leave">{t('admin.calendario.leave')}</span> : null}
                    {items.map((s) => {
                      const a = s.assignments.find((x) => x.profile_id === p.id)!;
                      const pr = data.projects.find((x) => x.id === s.project_id);
                      const w = countConflicts((warnings.get(s.id) ?? []).filter((c) => c.profileId === p.id || c.profileId === null));
                      const dog = a.dog_id ? data.dogs.find((g) => g.id === a.dog_id)?.name : null;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          className={`shp${s.kind === 'training' ? ' training' : ''}${w ? ' cf' : ''}`}
                          style={colorVars(pr?.color ?? 'blue')}
                          onClick={(e) => {
                            e.stopPropagation();
                            onPick(s.id);
                          }}
                        >
                          {w ? '! ' : ''}
                          {hm(s.starts_at)}-{hm(s.ends_at)} {pr?.code_name}
                          {dog ? ` · ${dog}` : ''}
                        </button>
                      );
                    })}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function WeekView({
  data,
  days,
  today,
  shifts,
  warnings,
  selectedId,
  colorOf,
  nameOf,
  onPick,
  onEmpty,
}: {
  data: CalendarData | null;
  days: string[];
  today: string;
  shifts: Shift[];
  warnings: Map<string, Conflict[]>;
  selectedId: string | null;
  colorOf(s: Shift): string;
  nameOf(s: Shift): string;
  onPick(id: string): void;
  onEmpty(day: string, minutes: number): void;
}) {
  const scroller = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = OPEN_AT * HOUR;
  }, []);
  const now = new Date();
  const names = (s: Shift) => s.assignments.map((a) => data?.people.find((p) => p.id === a.profile_id)?.full_name ?? '').join(', ');
  return (
    <div className="week">
      <div className="week-head">
        <div />
        {days.map((d) => (
          <div key={d} className={d === today ? 'today' : ''}>
            {formatRome(romeToUtc(d, '12:00'), 'EEE')} <span className="day-num">{Number(d.slice(8))}</span>
          </div>
        ))}
      </div>
      <div className="week-scroll" data-scroll="week" ref={scroller}>
        <div className="week-body" style={{ height: 24 * HOUR }}>
          <div className="week-hours">
            {Array.from({ length: 24 }, (_, h) => (
              <div key={h} style={{ height: HOUR }}>
                {String(h).padStart(2, '0')}:00
              </div>
            ))}
          </div>
          {days.map((d) => {
            const ds = romeToUtc(d, '00:00').getTime();
            const de = romeToUtc(addLocalDays(d, 1), '00:00').getTime();
            const segs = shifts
              .filter((s) => Date.parse(s.starts_at) < de && Date.parse(s.ends_at) > ds)
              .map((s) => ({
                id: s.id,
                s,
                a: (Math.max(Date.parse(s.starts_at), ds) - ds) / 60000,
                b: (Math.min(Date.parse(s.ends_at), de) - ds) / 60000,
                cp: Date.parse(s.starts_at) < ds,
                cn: Date.parse(s.ends_at) > de,
              }));
            const click = (e: MouseEvent<HTMLDivElement>) => {
              const top = e.currentTarget.getBoundingClientRect().top;
              const min = Math.floor((((e.clientY - top) / HOUR) * 60) / 30) * 30;
              onEmpty(d, Math.max(0, Math.min(min, 23 * 60 + 30)));
            };
            return (
              <div key={d} className="week-day" data-testid={TID.calendarDay(d)} data-today={d === today ? 'true' : 'false'} onClick={click}>
                {layoutDay(segs).map((g) => {
                  const sel = g.id === selectedId;
                  const w = countConflicts(warnings.get(g.id) ?? []);
                  const h = Math.max(20, ((g.b - g.a) * HOUR) / 60 - 1);
                  return (
                    <button
                      key={g.id}
                      type="button"
                      data-testid={TID.calendarEvent(g.id)}
                      className={`ev${g.s.kind === 'training' ? ' training' : ''}${w ? ' cf' : ''}${sel ? ' sel' : ''}`}
                      style={{
                        ...colorVars(colorOf(g.s), sel),
                        top: (g.a * HOUR) / 60,
                        height: h,
                        // a sinistra resta una striscia libera: si clicca lì per un turno nuovo anche sotto un evento (D-46)
                        left: `calc(var(--admin-calendar-gutter) + (100% - var(--admin-calendar-gutter)) * ${g.lane / g.n})`,
                        width: `calc((100% - var(--admin-calendar-gutter)) / ${g.n} - 2px)`,
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onPick(g.id);
                      }}
                    >
                      <b>
                        {w ? '! ' : ''}
                        {nameOf(g.s)}
                      </b>
                      <span>
                        {g.cp ? '↳ ' : ''}
                        {hm(g.s.starts_at)}–{hm(g.s.ends_at)}
                        {g.cn ? ' →' : ''}
                      </span>
                      {h >= 60 ? <span className="ev-names">{names(g.s)}</span> : null}
                    </button>
                  );
                })}
                {d === today ? <div className="now-line" data-testid={TID.nowLine} style={{ top: ((now.getTime() - ds) / 60000 / 60) * HOUR }} /> : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
