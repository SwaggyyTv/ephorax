'use client';
// A-13 Impostazioni → Utenti (09): come A-05 ma con email, Reinvia invito (invite-user con resend), Disattiva/Riattiva
// (set-user-active, non su sé stessi) e, per gli admin, Azzera verifica in due passaggi (reset-mfa, non per sé stessi)
// con la conferma di A-13. T-10, TC-289.
import { errorText, t } from '@ephorax/shared';
import { useState } from 'react';
import { useAuth } from '../auth';
import { callFn, type Operator } from '../operatori/data';
import { OperatorsTable } from '../operatori/List';
import { useOperators } from '../operatori/useOperators';
import { LoadError } from '../ui/LoadError';
import { Modal } from '../ui/Modal';

export function Utenti() {
  const { phase, requireAal2 } = useAuth();
  const me = phase.kind === 'ready' ? phase.profile.id : '';
  const { ops, dogs, types, error, reload, today } = useOperators();
  const [confirm, setConfirm] = useState<Operator | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function run(fn: () => Promise<unknown>, done?: string) {
    setMsg(null);
    if (!(await requireAal2())) return;
    try {
      await fn();
      if (done) setMsg(done);
      void reload();
    } catch (x) {
      setMsg(errorText((x as Error).message));
    }
  }

  const actions = (op: Operator) => (
    <div className="row-buttons">
      <button className="btn btn-link" type="button" onClick={() => void run(() => callFn('invite-user', { email: op.email, resend: true }), t('admin.utenti.resent'))}>
        {t('admin.utenti.resend')}
      </button>
      {op.id !== me ? (
        <button className="btn btn-link" type="button" onClick={() => void run(() => callFn('set-user-active', { profile_id: op.id, active: !op.active }))}>
          {t(op.active ? 'admin.utenti.deactivate' : 'admin.utenti.reactivate')}
        </button>
      ) : null}
      {op.system_role === 'admin' && op.id !== me ? (
        <button className="btn btn-link" type="button" onClick={() => setConfirm(op)}>
          {t('admin.utenti.resetMfa')}
        </button>
      ) : null}
    </div>
  );

  return (
    <>
      {error ? <LoadError onRetry={() => void reload()} /> : null}
      {msg ? (
        <div className="notice" role="status">
          {msg}
        </div>
      ) : null}
      {ops ? <OperatorsTable ops={ops} dogs={dogs} types={types} today={today} showEmail extra={actions} /> : null}
      {confirm ? (
        <Modal title={t('admin.utenti.resetMfa')} onClose={() => setConfirm(null)}>
          <p>{t('admin.utenti.resetMfaText', { nome: confirm.legal_name })}</p>
          <div className="modal-actions">
            <button className="btn btn-secondary" type="button" onClick={() => setConfirm(null)}>
              {t('common.cancel')}
            </button>
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => {
                const op = confirm;
                setConfirm(null);
                void run(() => callFn('reset-mfa', { profile_id: op.id }), t('admin.utenti.resetDone'));
              }}
            >
              {t('admin.utenti.resetMfa')}
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
