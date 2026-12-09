'use client';
// A-13 Progetti (09): tabella e modale (Nome in codice, Tipo, Colore, Luogo, mappa, Raggio 25–2000 m con cursore,
// Latitudine e Longitudine a mano, Attivo). Modifica diretta dell'anagrafica (registro dal trigger); un progetto nuovo
// crea il suo canale chat (trigger ensure_project_channel, TC-293). T-12, TC-294.
import { errorText, t } from '@ephorax/shared';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../auth';
import { supabase } from '../supabase';
import { LoadError } from '../ui/LoadError';
import { Modal } from '../ui/Modal';
import { PlaceSearch } from './PlaceSearch';
import { ProjectMap } from './ProjectMap';

const COLORS = ['blue', 'purple', 'pink', 'sand', 'sage'] as const;
type Color = (typeof COLORS)[number];
interface Project {
  id?: string;
  code_name: string;
  project_type: string;
  color: Color;
  location_name: string;
  lat: number;
  lng: number;
  radius_m: number;
  active: boolean;
}
interface PType {
  code: string;
  label_it: string;
}
// punto di partenza di un progetto nuovo: Milano, finché l'admin non clicca sulla mappa
const START = { lat: 45.4642, lng: 9.19 };

export function Progetti() {
  const [rows, setRows] = useState<Project[] | null>(null);
  const [types, setTypes] = useState<PType[]>([]);
  const [error, setError] = useState(false);
  const [edit, setEdit] = useState<Project | null>(null);
  const reload = useCallback(async () => {
    const sb = supabase();
    const [p, ty] = await Promise.all([
      sb
        .from('projects')
        .select('id, code_name, project_type, color, location_name, lat, lng, radius_m, active')
        .order('code_name'),
      sb.from('project_types').select('code, label_it').order('code'),
    ]);
    if (p.error || ty.error) return setError(true);
    setRows(p.data as Project[]);
    setTypes(ty.data as PType[]);
    setError(false);
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  const typeLabel = (c: string) => types.find((x) => x.code === c)?.label_it ?? c;

  return (
    <>
      <div className="tab-actions">
        <button
          className="btn btn-primary"
          type="button"
          onClick={() =>
            setEdit({
              code_name: '',
              project_type: types[0]?.code ?? '',
              color: 'blue',
              location_name: '',
              ...START,
              radius_m: 150,
              active: true,
            })
          }
        >
          {t('admin.impostazioni.progetti.new')}
        </button>
      </div>
      {error ? <LoadError onRetry={() => void reload()} /> : null}
      {rows ? (
        <table className="table">
          <thead>
            <tr>
              <th>{t('admin.impostazioni.progetti.codeName')}</th>
              <th>{t('admin.impostazioni.progetti.type')}</th>
              <th>{t('admin.impostazioni.progetti.location')}</th>
              <th>{t('admin.impostazioni.progetti.radius')}</th>
              <th>{t('admin.impostazioni.progetti.active')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className="row-link" onClick={() => setEdit(p)}>
                <td>
                  <span className="project-dot" style={{ background: `var(--project-${p.color}-solid)` }} />
                  {p.code_name}
                </td>
                <td>{typeLabel(p.project_type)}</td>
                <td>{p.location_name}</td>
                <td>{t('admin.impostazioni.progetti.radiusValue', { r: p.radius_m })}</td>
                <td>
                  {p.active ? t('admin.impostazioni.certificazioni.yes') : t('admin.impostazioni.certificazioni.no')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {edit ? (
        <ProjectModal
          initial={edit}
          types={types}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            void reload();
          }}
        />
      ) : null}
    </>
  );
}

/** Nuovo progetto aperto da fuori (editor del turno, A-02): carica i tipi e restituisce l'id del progetto creato. */
export function NewProjectModal({ onClose, onSaved }: { onClose(): void; onSaved(id: string): void }) {
  const [types, setTypes] = useState<PType[] | null>(null);
  useEffect(() => {
    void supabase()
      .from('project_types')
      .select('code, label_it')
      .order('code')
      .then(({ data }) => setTypes((data as PType[] | null) ?? []));
  }, []);
  if (!types) return null;
  return (
    <ProjectModal
      initial={{
        code_name: '',
        project_type: types[0]?.code ?? '',
        color: 'blue',
        location_name: '',
        ...START,
        radius_m: 150,
        active: true,
      }}
      types={types}
      onClose={onClose}
      onSaved={(id) => id && onSaved(id)}
    />
  );
}

function ProjectModal({
  initial,
  types,
  onClose,
  onSaved,
}: {
  initial: Project;
  types: PType[];
  onClose(): void;
  onSaved(id?: string): void;
}) {
  const { requireAal2 } = useAuth();
  const [p, setP] = useState<Project>(initial);
  // i campi delle coordinate restano testo mentre si scrive; il punto si sposta quando il numero è valido
  const [latText, setLatText] = useState(String(initial.lat));
  const [lngText, setLngText] = useState(String(initial.lng));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Project>) => setP((x) => ({ ...x, ...patch }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!(await requireAal2())) return;
    setBusy(true);
    setErr(null);
    const row = { ...p, code_name: p.code_name.trim(), location_name: p.location_name.trim() };
    const { id, ...fields } = row;
    const res = id
      ? await supabase().from('projects').update(fields).eq('id', id)
      : await supabase().from('projects').insert(fields).select('id').single();
    setBusy(false);
    if (res.error) return setErr(errorText(res.error.code === '42501' ? 'FORBIDDEN' : 'VALIDATION'));
    onSaved(id ?? (res.data as { id: string } | null)?.id);
  }

  return (
    <Modal title={initial.id ? initial.code_name : t('admin.impostazioni.progetti.new')} onClose={onClose}>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <label className="field">
          {t('admin.impostazioni.progetti.codeName')}
          <input value={p.code_name} onChange={(e) => set({ code_name: e.target.value })} required maxLength={20} />
        </label>
        <label className="field">
          {t('admin.impostazioni.progetti.type')}
          <select value={p.project_type} onChange={(e) => set({ project_type: e.target.value })}>
            {types.map((ty) => (
              <option key={ty.code} value={ty.code}>
                {ty.label_it}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {t('admin.impostazioni.progetti.color')}
          <select value={p.color} onChange={(e) => set({ color: e.target.value as Color })}>
            {COLORS.map((c) => (
              <option key={c} value={c}>
                {t(`admin.impostazioni.progetti.colors.${c}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {t('admin.impostazioni.progetti.location')}
          <PlaceSearch
            value={p.location_name}
            onChange={(v) => set({ location_name: v })}
            onPick={(pl) => {
              set({ location_name: pl.name, lat: pl.lat, lng: pl.lng });
              setLatText(String(pl.lat));
              setLngText(String(pl.lng));
            }}
          />
        </label>
        <ProjectMap
          lat={p.lat}
          lng={p.lng}
          radius={p.radius_m}
          onPick={(lat, lng) => {
            set({ lat, lng });
            setLatText(String(lat));
            setLngText(String(lng));
          }}
        />
        <div className="hint">{t('admin.impostazioni.progetti.mapHint')}</div>
        <div className="field-row">
          <label className="field">
            {t('admin.impostazioni.progetti.lat')}
            <input
              inputMode="decimal"
              value={latText}
              onChange={(e) => {
                setLatText(e.target.value);
                const v = Number(e.target.value);
                if (e.target.value.trim() && Number.isFinite(v) && Math.abs(v) <= 90) set({ lat: v });
              }}
              required
            />
          </label>
          <label className="field">
            {t('admin.impostazioni.progetti.lng')}
            <input
              inputMode="decimal"
              value={lngText}
              onChange={(e) => {
                setLngText(e.target.value);
                const v = Number(e.target.value);
                if (e.target.value.trim() && Number.isFinite(v) && Math.abs(v) <= 180) set({ lng: v });
              }}
              required
            />
          </label>
        </div>
        <div className="field">
          <label htmlFor="project-radius">{t('admin.impostazioni.progetti.radius')}</label>
          <div className="field-row">
            <input
              type="range"
              min={25}
              max={2000}
              step={5}
              value={p.radius_m}
              aria-hidden="true"
              tabIndex={-1}
              onChange={(e) => set({ radius_m: Number(e.target.value) })}
            />
            <input
              id="project-radius"
              type="number"
              min={25}
              max={2000}
              value={p.radius_m}
              onChange={(e) => set({ radius_m: Number(e.target.value) })}
              required
            />
          </div>
        </div>
        <label className="check">
          <input type="checkbox" checked={p.active} onChange={(e) => set({ active: e.target.checked })} />
          {t('admin.impostazioni.progetti.active')}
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
