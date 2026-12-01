'use client';
// A-12 Registro (09; R-90, R-91): elenco cronologico di audit_log, più recenti prima, con data e ora e il testo di R-90
// (audit_entries, calcolato in SQL dagli stessi testi di it.json). Filtri: tipo di azione, persona, periodo. Sola
// lettura. Chip "Su sé stesso" con self_decision (D-17). T-26, TC-381.
import { auditTemplate, fillAudit, formatRome, resources, t, type AuditTexts } from '@ephorax/shared';
import { useEffect, useMemo, useState } from 'react';
import { PageHead } from '../Shell';
import { supabase } from '../supabase';
import { LoadError } from '../ui/LoadError';

interface Row {
  id: string;
  at: string;
  action: string;
  text: string;
  self_decision: boolean;
}
const LIMIT = 500;
const TEXTS = resources.it.translation.audit.text as AuditTexts;
// un'opzione per ogni azione di R-90: il nome è il testo senza i segnaposto (es. "Servizio aperto da")
const ACTIONS: [string, string][] = Object.entries(TEXTS).flatMap(([g, acts]) =>
  Object.keys(acts as AuditTexts).map((a): [string, string] => {
    const code = `${g}.${a}`;
    return [
      code,
      fillAudit(auditTemplate(TEXTS, code), {})
        .replace(/[:(]\s*$/, '')
        .trim() || code,
    ];
  }),
);

export function Registro() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [people, setPeople] = useState<{ id: string; full_name: string }[]>([]);
  const [f, setF] = useState({ action: '', person: '', from: '', to: '' });
  const [error, setError] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    void supabase()
      .from('profiles')
      .select('id, full_name')
      .order('full_name')
      .then(({ data }) => setPeople(data ?? []));
  }, []);

  useEffect(() => {
    let live = true;
    setError(false);
    setRows(null); // con filtri nuovi niente righe vecchie a schermo mentre arriva la risposta
    void supabase()
      .rpc('audit_entries', {
        p_action: f.action || null,
        p_profile_id: f.person || null,
        p_from: f.from || null,
        p_to: f.to || null,
        p_limit: LIMIT,
      })
      .then(({ data, error: e }) => {
        if (!live) return;
        if (e) return setError(true);
        setRows(((data as { data: Row[] } | null)?.data ?? []) as Row[]);
      });
    return () => {
      live = false;
    };
  }, [f.action, f.person, f.from, f.to, tick]);

  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const options = useMemo(() => [...ACTIONS].sort((a, b) => a[1].localeCompare(b[1], 'it')), []);

  return (
    <>
      <PageHead title={t('admin.nav.registro')} />
      <div className="toolbar">
        <label className="field-inline">
          <span>{t('admin.registro.action')}</span>
          <select
            aria-label={t('admin.registro.action')}
            value={f.action}
            onChange={(e) => set({ action: e.target.value })}
          >
            <option value="">{t('admin.registro.allActions')}</option>
            {options.map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="field-inline">
          <span>{t('admin.registro.person')}</span>
          <select
            aria-label={t('admin.registro.person')}
            value={f.person}
            onChange={(e) => set({ person: e.target.value })}
          >
            <option value="">{t('admin.registro.everyone')}</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name}
              </option>
            ))}
          </select>
        </label>
        <label className="field-inline">
          <span>{t('admin.registro.from')}</span>
          <input
            type="date"
            aria-label={t('admin.registro.from')}
            value={f.from}
            max={f.to || undefined}
            onChange={(e) => set({ from: e.target.value })}
          />
        </label>
        <label className="field-inline">
          <span>{t('admin.registro.to')}</span>
          <input
            type="date"
            aria-label={t('admin.registro.to')}
            value={f.to}
            min={f.from || undefined}
            onChange={(e) => set({ to: e.target.value })}
          />
        </label>
        <button
          type="button"
          className="btn btn-link"
          onClick={() => setF({ action: '', person: '', from: '', to: '' })}
        >
          {t('admin.registro.reset')}
        </button>
      </div>
      {error ? <LoadError onRetry={() => setTick((x) => x + 1)} /> : null}
      {rows ? (
        <>
          <p className="muted">
            {rows.length >= LIMIT
              ? t('admin.registro.limit', { n: LIMIT })
              : t('admin.registro.count', { n: rows.length })}
          </p>
          {rows.length ? (
            <ul className="plain-list history audit-list">
              {rows.map((r) => (
                <li key={r.id}>
                  <time className="mono" dateTime={r.at}>
                    {formatRome(new Date(r.at), 'dd/MM/yyyy HH:mm')}
                  </time>{' '}
                  {r.text}
                  {r.self_decision ? <span className="chip chip-warn">{t('admin.registro.self')}</span> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">{t('admin.registro.empty')}</p>
          )}
        </>
      ) : null}
    </>
  );
}
