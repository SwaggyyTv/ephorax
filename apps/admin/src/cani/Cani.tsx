'use client';
// A-07 Cani e binomi (09): card con nome, chip Personale / Pool, "Antidroga · Patrol · Protezione", conduttore
// principale o conduttori, select Stato (set_dog_status, R-80), turni futuri, avviso "Attenzione: {n} turni con un
// cane non disponibile". Nuovo cane → modale; un secondo cane personale per lo stesso proprietario lo rifiuta il
// database (one_personal_dog_per_owner, R-81). T-11, TC-87, TC-292.
import { errorText, t } from '@ephorax/shared';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../auth';
import { PageHead } from '../Shell';
import { supabase } from '../supabase';
import { LoadError } from '../ui/LoadError';
import { Modal } from '../ui/Modal';

type Status = 'operational' | 'training' | 'resting' | 'injured';
const STATUSES: Status[] = ['operational', 'training', 'resting', 'injured'];
interface Dog {
  id: string;
  name: string;
  ownership: 'personal' | 'pool';
  owner_id: string | null;
  olfactory: 'antidroga' | 'edd' | 'none';
  patrol: boolean;
  protection: boolean;
  status: Status;
  active: boolean;
  handlers: { profile_id: string; is_primary: boolean; valid_to: string | null }[];
}
interface Person {
  id: string;
  full_name: string;
  is_k9: boolean;
}

export function skills(d: Pick<Dog, 'olfactory' | 'patrol' | 'protection'>): string {
  return [d.olfactory !== 'none' ? t(`dogSkills.${d.olfactory}`) : null, d.patrol ? t('dogSkills.patrol') : null, d.protection ? t('dogSkills.protection') : null]
    .filter(Boolean)
    .join(' · ');
}

export function Cani() {
  const { requireAal2 } = useAuth();
  const [dogs, setDogs] = useState<Dog[] | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [future, setFuture] = useState<Record<string, number>>({});
  const [warn, setWarn] = useState<Record<string, number>>({});
  const [error, setError] = useState(false);
  const [creating, setCreating] = useState(false);

  const reload = useCallback(async () => {
    const sb = supabase();
    const [d, p, a] = await Promise.all([
      sb.from('dogs').select('id, name, ownership, owner_id, olfactory, patrol, protection, status, active, handlers:dog_handlers(profile_id, is_primary, valid_to)').order('name'),
      sb.from('profiles').select('id, full_name, is_k9').order('full_name'),
      sb.from('shift_assignments').select('dog_id, shifts!inner(starts_at, deleted_at)').not('dog_id', 'is', null).gt('shifts.starts_at', new Date().toISOString()).is('shifts.deleted_at', null),
    ]);
    if (d.error || p.error || a.error) return setError(true);
    setDogs(d.data as Dog[]);
    setPeople(p.data as Person[]);
    const n: Record<string, number> = {};
    for (const r of a.data as { dog_id: string }[]) n[r.dog_id] = (n[r.dog_id] ?? 0) + 1;
    setFuture(n);
    setError(false);
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);

  async function changeStatus(dog: Dog, status: Status) {
    if (!(await requireAal2())) return;
    setDogs((x) => x?.map((d) => (d.id === dog.id ? { ...d, status } : d)) ?? null);
    const { data, error: e } = await supabase().rpc('set_dog_status', { p_dog_id: dog.id, p_status: status });
    if (e) {
      setDogs((x) => x?.map((d) => (d.id === dog.id ? { ...d, status: dog.status } : d)) ?? null);
      return;
    }
    const ids = ((data as { data: { affected_shift_ids: string[] } }).data.affected_shift_ids ?? []).length;
    setWarn((w) => ({ ...w, [dog.id]: status === 'operational' ? 0 : ids }));
  }

  const nameOf = (id: string) => people.find((p) => p.id === id)?.full_name ?? '';
  return (
    <>
      <PageHead
        title={t('admin.nav.cani')}
        actions={
          <button className="btn btn-primary" type="button" onClick={() => setCreating(true)}>
            {t('admin.cani.new')}
          </button>
        }
      />
      {error ? <LoadError onRetry={() => void reload()} /> : null}
      <div className="card-grid">
        {(dogs ?? []).map((d) => {
          const current = d.handlers.filter((h) => !h.valid_to);
          const primary = d.ownership === 'personal' && d.owner_id ? d.owner_id : current.find((h) => h.is_primary)?.profile_id;
          const handlerText = primary
            ? t('admin.cani.primaryHandler', { name: nameOf(primary) })
            : current.length
              ? t('admin.cani.handlers', { names: current.map((h) => nameOf(h.profile_id)).join(', ') })
              : t('admin.cani.noHandlers');
          return (
            <article key={d.id} className="card" aria-label={d.name}>
              <div className="chips">
                <h2 className="card-title">{d.name}</h2>
                <span className="chip">{t(d.ownership === 'personal' ? 'admin.cani.personal' : 'admin.cani.pool')}</span>
              </div>
              {skills(d) ? <div>{skills(d)}</div> : null}
              <div className="muted">{handlerText}</div>
              <label className="field">
                {t('admin.cani.status')}
                <select value={d.status} onChange={(e) => void changeStatus(d, e.target.value as Status)}>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {t(`dogStatus.${s}`)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="muted">{t('admin.cani.futureShifts', { n: future[d.id] ?? 0 })}</div>
              {warn[d.id] ? (
                <div className="warn" role="status">
                  {t('admin.cani.unavailable', { n: warn[d.id]! })}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
      {creating ? (
        <NewDog
          people={people.filter((p) => p.is_k9)}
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

function NewDog({ people, onClose, onCreated }: { people: Person[]; onClose(): void; onCreated(): void }) {
  const { requireAal2 } = useAuth();
  const [name, setName] = useState('');
  const [ownership, setOwnership] = useState<'personal' | 'pool'>('pool');
  const [owner, setOwner] = useState('');
  const [olfactory, setOlfactory] = useState<Dog['olfactory']>('none');
  const [patrol, setPatrol] = useState(false);
  const [protection, setProtection] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!(await requireAal2())) return;
    setBusy(true);
    setErr(null);
    const personal = ownership === 'personal';
    const { error } = await supabase()
      .from('dogs')
      .insert({ name: name.trim(), ownership, owner_id: personal ? owner || null : null, olfactory, patrol, protection });
    setBusy(false);
    // 23505: il proprietario ha già un cane personale (one_personal_dog_per_owner); 23514/23502: campi incoerenti
    if (error) return setErr(errorText(error.code === '42501' ? 'FORBIDDEN' : 'VALIDATION'));
    onCreated();
  }

  return (
    <Modal title={t('admin.cani.new')} onClose={onClose}>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <label className="field">
          {t('admin.cani.name')}
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} />
        </label>
        <fieldset className="form">
          <legend className="muted">{t('admin.cani.ownership')}</legend>
          <label className="check">
            <input type="radio" name="ownership" checked={ownership === 'pool'} onChange={() => setOwnership('pool')} />
            {t('admin.cani.pool')}
          </label>
          <label className="check">
            <input type="radio" name="ownership" checked={ownership === 'personal'} onChange={() => setOwnership('personal')} />
            {t('admin.cani.personal')}
          </label>
        </fieldset>
        {ownership === 'personal' ? (
          <label className="field">
            {t('admin.cani.owner')}
            <select value={owner} onChange={(e) => setOwner(e.target.value)} required>
              <option value="" />
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="field">
          {t('admin.cani.olfactory')}
          <select value={olfactory} onChange={(e) => setOlfactory(e.target.value as Dog['olfactory'])}>
            <option value="none">{t('admin.cani.noOlfactory')}</option>
            <option value="antidroga">{t('dogSkills.antidroga')}</option>
            <option value="edd">{t('dogSkills.edd')}</option>
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={patrol} onChange={(e) => setPatrol(e.target.checked)} />
          {t('admin.cani.patrol')}
        </label>
        <label className="check">
          <input type="checkbox" checked={protection} onChange={(e) => setProtection(e.target.checked)} />
          {t('admin.cani.protection')}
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
