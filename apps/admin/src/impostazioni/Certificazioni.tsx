'use client';
// A-13 Certificazioni (09): codice, etichetta, ha scadenza. Nel primo rilascio solo l'italiano: label_en prende lo
// stesso testo di label_it (D-13). T-12, TC-295.
import { errorText, t } from '@ephorax/shared';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../auth';
import { supabase } from '../supabase';
import { LoadError } from '../ui/LoadError';
import { Modal } from '../ui/Modal';

interface Cert {
  code: string;
  label_it: string;
  has_expiry: boolean;
}

export function Certificazioni() {
  const [rows, setRows] = useState<Cert[] | null>(null);
  const [error, setError] = useState(false);
  const [creating, setCreating] = useState(false);
  const reload = useCallback(async () => {
    const { data, error: e } = await supabase().from('certification_types').select('code, label_it, has_expiry').order('code');
    if (e) return setError(true);
    setRows(data as Cert[]);
    setError(false);
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  const yes = (v: boolean) => t(v ? 'admin.impostazioni.certificazioni.yes' : 'admin.impostazioni.certificazioni.no');
  return (
    <>
      <div className="tab-actions">
        <button className="btn btn-primary" type="button" onClick={() => setCreating(true)}>
          {t('admin.impostazioni.certificazioni.new')}
        </button>
      </div>
      {error ? <LoadError onRetry={() => void reload()} /> : null}
      {rows ? (
        <table className="table">
          <thead>
            <tr>
              <th>{t('admin.impostazioni.certificazioni.code')}</th>
              <th>{t('admin.impostazioni.certificazioni.label')}</th>
              <th>{t('admin.impostazioni.certificazioni.hasExpiry')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.code}>
                <td className="muted">{c.code}</td>
                <td>{c.label_it}</td>
                <td>{yes(c.has_expiry)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {creating ? (
        <NewCert
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            void reload();
          }}
        />
      ) : null}
    </>
  );
}

function NewCert({ onClose, onCreated }: { onClose(): void; onCreated(): void }) {
  const { requireAal2 } = useAuth();
  const [code, setCode] = useState('');
  const [label, setLabel] = useState('');
  const [expiry, setExpiry] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!(await requireAal2())) return;
    setBusy(true);
    setErr(null);
    const l = label.trim();
    const { error } = await supabase().from('certification_types').insert({ code: code.trim(), label_it: l, label_en: l, has_expiry: expiry });
    setBusy(false);
    if (error) return setErr(errorText(error.code === '42501' ? 'FORBIDDEN' : 'VALIDATION'));
    onCreated();
  }
  return (
    <Modal title={t('admin.impostazioni.certificazioni.new')} onClose={onClose}>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <label className="field">
          {t('admin.impostazioni.certificazioni.code')}
          <input value={code} onChange={(e) => setCode(e.target.value)} required pattern="[a-z][a-z0-9_]*" maxLength={40} />
        </label>
        <label className="field">
          {t('admin.impostazioni.certificazioni.label')}
          <input value={label} onChange={(e) => setLabel(e.target.value)} required maxLength={60} />
        </label>
        <label className="check">
          <input type="checkbox" checked={expiry} onChange={(e) => setExpiry(e.target.checked)} />
          {t('admin.impostazioni.certificazioni.hasExpiry')}
        </label>
        {err ? (
          <div className="error" role="alert">
            {err}
          </div>
        ) : null}
        <div className="modal-actions">
          <button className="btn btn-secondary" type="button" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
