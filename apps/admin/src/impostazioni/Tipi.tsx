'use client';
// A-13 Tipi di progetto e requisiti (09): tipo, operativo sì/no, certificazioni richieste. Ogni spunta si salva
// subito ("Salvato"); registro master.updated dal trigger. T-12, TC-295.
import { errorText, t } from '@ephorax/shared';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth';
import { supabase } from '../supabase';
import { LoadError } from '../ui/LoadError';

interface PType {
  code: string;
  label_it: string;
  is_operational: boolean;
}
interface Cert {
  code: string;
  label_it: string;
}

export function Tipi() {
  const { requireAal2 } = useAuth();
  const [types, setTypes] = useState<PType[] | null>(null);
  const [certs, setCerts] = useState<Cert[]>([]);
  const [req, setReq] = useState<Set<string>>(new Set());
  const [error, setError] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const reload = useCallback(async () => {
    const sb = supabase();
    const [ty, c, r] = await Promise.all([
      sb.from('project_types').select('code, label_it, is_operational').order('code'),
      sb.from('certification_types').select('code, label_it').order('code'),
      sb.from('project_type_requirements').select('project_type, cert_code'),
    ]);
    if (ty.error || c.error || r.error) return setError(true);
    setTypes(ty.data as PType[]);
    setCerts(c.data as Cert[]);
    setReq(new Set((r.data as { project_type: string; cert_code: string }[]).map((x) => `${x.project_type}:${x.cert_code}`)));
    setError(false);
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);

  async function save(fn: () => PromiseLike<{ error: { code?: string } | null }>, undo: () => void) {
    setMsg(null);
    if (!(await requireAal2())) return undo();
    const { error: e } = await fn();
    if (e) {
      undo();
      return setMsg(errorText(e.code === '42501' ? 'FORBIDDEN' : 'VALIDATION'));
    }
    setMsg(t('common.saved'));
  }

  function toggleReq(type: string, cert: string, on: boolean) {
    const k = `${type}:${cert}`;
    const flip = (v: boolean) =>
      setReq((x) => {
        const y = new Set(x);
        if (v) y.add(k);
        else y.delete(k);
        return y;
      });
    flip(on);
    const db = supabase().from('project_type_requirements');
    void save(() => (on ? db.insert({ project_type: type, cert_code: cert }) : db.delete().eq('project_type', type).eq('cert_code', cert)), () => flip(!on));
  }

  function toggleOperational(ty: PType, on: boolean) {
    const setOp = (v: boolean) => setTypes((x) => x?.map((y) => (y.code === ty.code ? { ...y, is_operational: v } : y)) ?? null);
    setOp(on);
    void save(() => supabase().from('project_types').update({ is_operational: on }).eq('code', ty.code), () => setOp(!on));
  }

  return (
    <>
      {error ? <LoadError onRetry={() => void reload()} /> : null}
      {types ? (
        <table className="table">
          <thead>
            <tr>
              <th>{t('admin.impostazioni.tipi.type')}</th>
              <th>{t('admin.impostazioni.tipi.operational')}</th>
              <th>{t('admin.impostazioni.tipi.requirements')}</th>
            </tr>
          </thead>
          <tbody>
            {types.map((ty) => (
              <tr key={ty.code}>
                <td>
                  {ty.label_it} <span className="muted">{ty.code}</span>
                </td>
                <td>
                  <label className="check">
                    <input type="checkbox" checked={ty.is_operational} onChange={(e) => toggleOperational(ty, e.target.checked)} />
                    {t('admin.impostazioni.tipi.operational')}
                  </label>
                </td>
                <td>
                  <div className="chips">
                    {certs.map((c) => (
                      <label key={c.code} className="check">
                        <input type="checkbox" checked={req.has(`${ty.code}:${c.code}`)} onChange={(e) => toggleReq(ty.code, c.code, e.target.checked)} />
                        {c.label_it}
                      </label>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <div className="save-state" aria-live="polite">
        {msg}
      </div>
    </>
  );
}
