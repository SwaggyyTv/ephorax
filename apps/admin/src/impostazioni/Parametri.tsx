'use client';
// A-13 Parametri (09): i valori di settings modificabili (riposo minimo, promemoria, conservazione dati) con
// descrizione. Si salvano quando il campo perde il fuoco ("Salvato"); registro dal trigger audit_master_data. T-12, TC-295.
import { errorText, t } from '@ephorax/shared';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth';
import { supabase } from '../supabase';
import { LoadError } from '../ui/LoadError';

/** Chiavi modificabili dal pannello e limiti (04 settings). Le altre restano nei dati di sistema. */
const KEYS: { key: string; min: number; max: number; weekday?: boolean }[] = [
  { key: 'rest_min_minutes', min: 0, max: 1440 },
  { key: 'end_reminder_after_minutes', min: 15, max: 1440 },
  { key: 'end_reminder_snooze_minutes', min: 5, max: 240 },
  { key: 'retention_months', min: 1, max: 120 },
  // D-59: giorno del riepilogo settimanale delle scadenze agli admin (1 = lunedì … 7 = domenica)
  { key: 'cert_summary_weekday', min: 1, max: 7, weekday: true },
];

export function Parametri() {
  const { requireAal2 } = useAuth();
  const [values, setValues] = useState<Record<string, string> | null>(null);
  const [saved, setSaved] = useState<Record<string, number>>({});
  const [error, setError] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const reload = useCallback(async () => {
    const { data, error: e } = await supabase()
      .from('settings')
      .select('key, value')
      .in(
        'key',
        KEYS.map((k) => k.key),
      );
    if (e) return setError(true);
    const v = Object.fromEntries((data as { key: string; value: number }[]).map((r) => [r.key, Number(r.value)]));
    setSaved(v);
    setValues(Object.fromEntries(Object.entries(v).map(([k, n]) => [k, String(n)])));
    setError(false);
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);

  async function save(key: string, min: number, max: number, raw?: string) {
    const n = Number(raw ?? values?.[key]);
    if (!Number.isInteger(n) || n < min || n > max) return setMsg(errorText('VALIDATION'));
    if (n === saved[key]) return;
    setMsg(null);
    if (!(await requireAal2())) return;
    const { error: e } = await supabase().from('settings').update({ value: n }).eq('key', key);
    if (e) return setMsg(errorText(e.code === '42501' ? 'FORBIDDEN' : 'VALIDATION'));
    setSaved((s) => ({ ...s, [key]: n }));
    setMsg(t('common.saved'));
  }

  return (
    <>
      {error ? <LoadError onRetry={() => void reload()} /> : null}
      {values ? (
        <section className="card">
          {KEYS.map(({ key, min, max, weekday }) => (
            <div key={key} className="field">
              <label htmlFor={`setting-${key}`}>{t(`admin.impostazioni.parametri.${key}.label`)}</label>
              {weekday ? (
                <select
                  id={`setting-${key}`}
                  value={values[key] ?? '1'}
                  onChange={(e) => {
                    const v = e.target.value;
                    setValues((x) => ({ ...x, [key]: v }));
                    void save(key, min, max, v);
                  }}
                >
                  {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                    <option key={d} value={String(d)}>
                      {t(`admin.impostazioni.parametri.weekday.${d}`)}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={`setting-${key}`}
                  type="number"
                  min={min}
                  max={max}
                  value={values[key] ?? ''}
                  onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
                  onBlur={() => void save(key, min, max)}
                />
              )}
              <div className="hint">
                {t(`admin.impostazioni.parametri.${key}.hint`)} <span className="muted">({key})</span>
              </div>
            </div>
          ))}
        </section>
      ) : null}
      <div className="save-state" aria-live="polite">
        {msg}
      </div>
    </>
  );
}
