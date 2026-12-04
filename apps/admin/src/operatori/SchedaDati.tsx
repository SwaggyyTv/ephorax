'use client';
// A-06 scheda "Scheda": Dati e Certificazioni e scadenze (09). Ogni campo si salva quando cambia (blur o scelta) e
// mostra "Salvato"; il registro lo scrive il trigger audit_master_data. Attivo passa da set-user-active (07).
// "Operatore K9" e la certificazione K9 sono lo stesso dato (sync_is_k9). T-10, TC-287, TC-289.
import { errorText, t } from '@ephorax/shared';
import { useState } from 'react';
import { useAuth } from '../auth';
import { Modal } from '../ui/Modal';
import { certLabel } from './CertChip';
import { callFn, countFutureShifts, setCert, setPersonalDog, updateProfile, type CertType, type Dog, type Operator } from './data';

/** Ordine dei valori iniziali di 04, poi le altre in ordine di codice; k9 è "Operatore K9" nei Dati. */
const ORDER = ['gun_license', 'driving_license', 'defensive_driving'];
const rank = (c: string) => (ORDER.includes(c) ? ORDER.indexOf(c) : ORDER.length);

export function SchedaDati({ op, types, dogs, self, onChanged }: { op: Operator; types: CertType[]; dogs: Dog[]; self: boolean; onChanged(): void }) {
  const { requireAal2 } = useAuth();
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [warn, setWarn] = useState<string | null>(null);
  // R-81: togliere il K9 a chi ha un cane personale chiede conferma ("Max diventerà un cane del pool. Continuare?")
  const [k9Confirm, setK9Confirm] = useState(false);
  const [first, setFirst] = useState(op.first_name);
  const [last, setLast] = useState(op.last_name);
  const [alias, setAlias] = useState(op.alias ?? '');
  const [phone, setPhone] = useState(op.phone ?? '');
  // Attivo segue subito il clic; se set-user-active rifiuta torna al valore del server
  const [active, setActiveLocal] = useState(op.active);
  const [dates, setDates] = useState<Record<string, string>>(Object.fromEntries(op.certs.map((c) => [c.cert_code, c.expires_on ?? ''])));
  const labels = Object.fromEntries(types.map((c) => [c.code, c.label_it]));
  const held = new Set(op.certs.map((c) => c.cert_code));
  // spuntata ma con scadenza obbligatoria ancora da scrivere (check_cert_expiry): si salva quando arriva la data
  const [pending, setPending] = useState<Set<string>>(new Set());
  const ownDog = dogs.find((d) => d.ownership === 'personal' && d.owner_id === op.id) ?? null;
  const freeDogs = dogs.filter((d) => d.active && d.ownership === 'pool');

  async function save(fn: () => Promise<unknown>) {
    setSaved(false);
    setErr(null);
    if (!(await requireAal2())) return false;
    try {
      await fn();
      setSaved(true);
      onChanged();
      return true;
    } catch (x) {
      const m = (x as { message?: string }).message ?? '';
      setErr(errorText(/^[A-Z_]+$/.test(m) ? m : 'VALIDATION'));
      return false;
    }
  }

  async function toggleActive(active: boolean) {
    setWarn(null);
    setActiveLocal(active);
    if (!active) {
      const n = await countFutureShifts(op.id);
      if (n > 0) setWarn(t('admin.operatori.futureShifts', { n }));
    }
    const ok = await save(() => callFn('set-user-active', { profile_id: op.id, active }));
    if (!ok) setActiveLocal(op.active);
  }

  const certTypes = types.filter((c) => c.code !== 'k9').sort((a, b) => rank(a.code) - rank(b.code) || a.code.localeCompare(b.code));

  return (
    <div className="card-grid">
      <section className="card">
        <h2 className="card-title">{t('admin.operatori.data')}</h2>
        {/* D-64.2: nome e cognome separati, nome in codice facoltativo e unico; nell'app si vede full_name */}
        <label className="field">
          {t('admin.operatori.name')}
          <input value={first} onChange={(e) => setFirst(e.target.value)} onBlur={() => first.trim() !== op.first_name && void save(() => updateProfile(op.id, { first_name: first.trim() }))} />
        </label>
        <label className="field">
          {t('admin.operatori.lastName')}
          <input value={last} onChange={(e) => setLast(e.target.value)} onBlur={() => last.trim() && last.trim() !== op.last_name && void save(() => updateProfile(op.id, { last_name: last.trim() }))} />
        </label>
        <label className="field">
          {t('admin.operatori.alias')}
          <input value={alias} maxLength={40} onChange={(e) => setAlias(e.target.value)} onBlur={() => alias.trim() !== (op.alias ?? '') && void save(() => updateProfile(op.id, { alias: alias.trim() || null }))} />
          <span className="muted">{t('admin.operatori.aliasHint')}</span>
        </label>
        <p className="muted">{t('admin.operatori.shownAs', { nome: op.full_name })}</p>
        <label className="field">
          {t('admin.operatori.phone')}
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} onBlur={() => phone.trim() !== (op.phone ?? '') && void save(() => updateProfile(op.id, { phone: phone.trim() || null }))} />
        </label>
        <label className="field">
          {t('admin.operatori.role')}
          <select
            value={op.system_role}
            disabled={self}
            onChange={(e) => {
              const role = e.target.value as Operator['system_role'];
              void save(() => updateProfile(op.id, { system_role: role, works_shifts: role === 'operator' ? true : op.works_shifts }));
            }}
          >
            <option value="operator">{t('roles.operator')}</option>
            <option value="admin">{t('roles.admin')}</option>
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={op.works_shifts} disabled={op.system_role === 'operator'} onChange={(e) => void save(() => updateProfile(op.id, { works_shifts: e.target.checked }))} />
          {t('admin.operatori.worksShifts')}
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={held.has('k9') && !k9Confirm}
            onChange={(e) => {
              if (!e.target.checked && ownDog) return setK9Confirm(true);
              void save(() => setCert(op.id, 'k9', e.target.checked, null));
            }}
          />
          {t('admin.operatori.k9Operator')}
        </label>
        {held.has('k9') ? (
          <label className="field">
            {t('admin.operatori.personalDog')}
            <select value={ownDog?.id ?? ''} onChange={(e) => void save(() => setPersonalDog(op.id, e.target.value || null, ownDog?.id ?? null))}>
              <option value="">{t('admin.operatori.noDog')}</option>
              {[...(ownDog ? [ownDog] : []), ...freeDogs].map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="check">
          <input type="checkbox" checked={active} disabled={self} onChange={(e) => void toggleActive(e.target.checked)} />
          {t('admin.operatori.active')}
        </label>
        <div className="hint">{self ? t('admin.operatori.lastAdmin') : t('admin.operatori.activeHint')}</div>
        {warn ? (
          <div className="warn" role="status">
            {warn}
          </div>
        ) : null}
      </section>

      <section className="card">
        <h2 className="card-title">{t('admin.operatori.certsTitle')}</h2>
        {certTypes.map((c) => {
          const label = certLabel(c.code, labels);
          const has = held.has(c.code) || pending.has(c.code);
          return (
            <div key={c.code} className="cert-row">
              <label className="check">
                <input
                  type="checkbox"
                  checked={has}
                  onChange={(e) => {
                    const on = e.target.checked;
                    if (on && c.has_expiry && !dates[c.code]) {
                      setPending((x) => new Set(x).add(c.code));
                      return;
                    }
                    setPending((x) => {
                      const y = new Set(x);
                      y.delete(c.code);
                      return y;
                    });
                    if (!on && !held.has(c.code)) return;
                    void save(() => setCert(op.id, c.code, on, c.has_expiry ? dates[c.code]! : null));
                  }}
                />
                {label}
              </label>
              {has && c.has_expiry ? (
                <label className="field field-inline">
                  {t('admin.operatori.expiry')}
                  <input
                    type="date"
                    value={dates[c.code] ?? ''}
                    onChange={(e) => {
                      // il campo data dà un valore solo quando la data è completa: si salva subito (al cambio campo)
                      const v = e.target.value;
                      setDates((x) => ({ ...x, [c.code]: v }));
                      if (v) void save(() => setCert(op.id, c.code, true, v));
                    }}
                  />
                </label>
              ) : null}
            </div>
          );
        })}
      </section>
      {k9Confirm && ownDog ? (
        <Modal title={t('admin.operatori.k9Operator')} onClose={() => setK9Confirm(false)}>
          <p>{t('admin.operatori.k9Loss', { cane: ownDog.name })}</p>
          <div className="modal-actions">
            <button className="btn btn-secondary" type="button" onClick={() => setK9Confirm(false)}>
              {t('common.cancel')}
            </button>
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => {
                // il cane passa al pool nel trigger sync_is_k9 (R-81)
                void save(() => setCert(op.id, 'k9', false, null)).then(() => setK9Confirm(false));
              }}
            >
              {t('common.continue')}
            </button>
          </div>
        </Modal>
      ) : null}
      <div className="save-state" aria-live="polite">
        {saved ? t('common.saved') : null}
        {err ? <span className="error">{err}</span> : null}
      </div>
    </div>
  );
}

