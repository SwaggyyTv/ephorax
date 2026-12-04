'use client';
// Modale "Nuovo operatore" (09 A-05): Nome, Cognome (D-64.2), Email, Telefono, Ruolo di sistema, Lavora sui turni, K9 → invite-user.
import { errorText, t } from '@ephorax/shared';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth';
import { Modal } from '../ui/Modal';
import { callFn } from './data';

export function NewOperator({ onClose, onCreated }: { onClose(): void; onCreated(): void }) {
  const { requireAal2 } = useAuth();
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'operator' | 'admin'>('operator');
  const [works, setWorks] = useState(true);
  const [k9, setK9] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!(await requireAal2())) return;
    setBusy(true);
    setErr(null);
    try {
      await callFn('invite-user', {
        first_name: first.trim(),
        last_name: last.trim(),
        email: email.trim(),
        phone: phone.trim() || null,
        system_role: role,
        works_shifts: role === 'operator' ? true : works,
        is_k9: k9,
      });
      onCreated();
    } catch (x) {
      setErr(errorText((x as Error).message));
      setBusy(false);
    }
  }

  return (
    <Modal title={t('admin.operatori.new')} onClose={onClose}>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <label className="field">
          {t('admin.operatori.name')}
          <input value={first} onChange={(e) => setFirst(e.target.value)} required maxLength={40} />
        </label>
        <label className="field">
          {t('admin.operatori.lastName')}
          <input value={last} onChange={(e) => setLast(e.target.value)} required maxLength={40} />
        </label>
        <label className="field">
          {t('admin.operatori.email')}
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="field">
          {t('admin.operatori.phone')}
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
        <label className="field">
          {t('admin.operatori.role')}
          <select value={role} onChange={(e) => setRole(e.target.value as 'operator' | 'admin')}>
            <option value="operator">{t('roles.operator')}</option>
            <option value="admin">{t('roles.admin')}</option>
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={role === 'operator' || works} disabled={role === 'operator'} onChange={(e) => setWorks(e.target.checked)} />
          {t('admin.operatori.worksShifts')}
        </label>
        <label className="check">
          <input type="checkbox" checked={k9} onChange={(e) => setK9(e.target.checked)} />
          {t('admin.operatori.k9')}
        </label>
        {err ? <div className="error">{err}</div> : null}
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
