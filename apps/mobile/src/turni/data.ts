// Turni sul telefono (08 M-02, M-03, M-23, M-24). Letture con la sessione (RLS: ognuno vede i suoi turni, l'admin
// tutti); scritture solo con le RPC save_shift e delete_shift (07). Gli avvisi vengono da conflicts() (R-11) con il
// contesto che la persona può leggere. Stessa forma dei dati del Calendario del pannello (apps/admin/src/calendar). T-15.
import { addLocalDays, romeToUtc, type ConflictContext, type ShiftLite } from '@ephorax/shared';
import { supabase } from '../supabase';

export interface Assignment {
  profile_id: string;
  dog_id: string | null;
  is_team_leader: boolean;
}
export interface Shift {
  id: string;
  project_id: string;
  starts_at: string;
  ends_at: string;
  is_open_ended: boolean;
  requires_k9: boolean;
  kind: 'operational' | 'training';
  notes: string | null;
  service_status: 'not_open' | 'open' | 'closed';
  updated_at: string;
  tl_report_notes: string | null;
  override_location_name: string | null;
  override_lat: number | null;
  override_lng: number | null;
  override_radius_m: number | null;
  assignments: Assignment[];
}
export interface Project {
  id: string;
  code_name: string;
  color: string;
  project_type: string;
  location_name: string;
  lat: number;
  lng: number;
  radius_m: number;
  active: boolean;
}
export interface Person {
  id: string;
  full_name: string;
  system_role: 'admin' | 'operator';
  works_shifts: boolean;
  is_k9: boolean;
  active: boolean;
}
export interface Dog {
  id: string;
  name: string;
  status: 'operational' | 'training' | 'resting' | 'injured';
  ownership: 'personal' | 'pool';
  owner_id: string | null;
  active: boolean;
}
export interface Leave {
  profile_id: string;
  start_date: string;
  end_date: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
}
export interface ShiftData {
  shifts: Shift[];
  projects: Project[];
  people: Person[];
  dogs: Dog[];
  leaves: Leave[];
  requirements: Record<string, string[]>;
  certLabels: Record<string, string>;
  ctx: ConflictContext;
}

const SHIFT =
  'id, project_id, starts_at, ends_at, is_open_ended, requires_k9, kind, notes, service_status, updated_at, tl_report_notes, override_location_name, override_lat, override_lng, override_radius_m, assignments:shift_assignments(profile_id, dog_id, is_team_leader)';

function check<T>(r: { data: T | null; error: unknown }): T {
  if (r.error) throw r.error;
  return r.data as T;
}

/** Turni che iniziano prima di `toIso` e finiscono dopo `fromIso` (RLS decide quali). */
export async function loadShifts(fromIso: string, toIso: string): Promise<ShiftData> {
  const sb = supabase;
  const [s, p, pe, d, l, req, ct, cert, st] = await Promise.all([
    sb
      .from('shifts')
      .select(SHIFT)
      .is('deleted_at', null)
      .lt('starts_at', toIso)
      .gt('ends_at', fromIso)
      .order('starts_at'),
    sb
      .from('projects')
      .select('id, code_name, color, project_type, location_name, lat, lng, radius_m, active')
      .order('code_name'),
    sb.from('profiles').select('id, full_name, system_role, works_shifts, is_k9, active').order('full_name'),
    sb.from('dogs').select('id, name, status, ownership, owner_id, active').order('name'),
    sb.from('leave_requests').select('profile_id, start_date, end_date, status').in('status', ['approved', 'pending']),
    sb.from('project_type_requirements').select('project_type, cert_code'),
    sb.from('certification_types').select('code, label_it'),
    sb.from('operator_certifications').select('profile_id, cert_code, expires_on'),
    sb.from('settings').select('key, value').in('key', ['rest_min_minutes', 'cert_expiry_warning_days']),
  ]);
  const shifts = check(s) as unknown as Shift[];
  const projects = check(p) as Project[];
  const people = check(pe) as Person[];
  const dogs = check(d) as Dog[];
  const leaves = check(l) as Leave[];
  const certs = check(cert) as { profile_id: string; cert_code: string; expires_on: string | null }[];
  const settings = Object.fromEntries(
    (check(st) as { key: string; value: number }[]).map((x) => [x.key, Number(x.value)]),
  );
  const requirements: Record<string, string[]> = {};
  for (const r of check(req) as { project_type: string; cert_code: string }[])
    (requirements[r.project_type] ??= []).push(r.cert_code);
  const certLabels = Object.fromEntries(
    (check(ct) as { code: string; label_it: string }[]).map((x) => [x.code, x.label_it]),
  );
  const ctx: ConflictContext = {
    shifts: shifts.map(toLite),
    profiles: Object.fromEntries(
      people.map((x) => [
        x.id,
        {
          name: x.full_name,
          isK9: x.is_k9,
          certs: certs
            .filter((c) => c.profile_id === x.id)
            .map((c) => ({ code: c.cert_code, expiresOn: c.expires_on })),
        },
      ]),
    ),
    dogs: Object.fromEntries(dogs.map((x) => [x.id, { name: x.name, status: x.status, ownerId: x.owner_id }])),
    leaves: leaves.map((x) => ({
      profileId: x.profile_id,
      startDate: x.start_date,
      endDate: x.end_date,
      status: x.status,
    })),
    projects: Object.fromEntries(projects.map((x) => [x.id, { name: x.code_name, typeCode: x.project_type }])),
    requirements,
    certLabels,
    settings: {
      restMinMinutes: settings.rest_min_minutes ?? 660,
      certWarnDays: settings.cert_expiry_warning_days ?? 30,
    },
  };
  return { shifts, projects, people, dogs, leaves, requirements, certLabels, ctx };
}

/** Settimana da lunedì (giorno locale), con due giorni prima e dopo per i turni vicini (R-11 riposo). */
export const loadWeek = (monday: string) =>
  loadShifts(
    romeToUtc(addLocalDays(monday, -2), '00:00').toISOString(),
    romeToUtc(addLocalDays(monday, 9), '00:00').toISOString(),
  );

/** M-02: da oggi a 30 giorni (più due giorni prima per gli avvisi). */
export const loadUpcoming = (today: string) =>
  loadShifts(
    romeToUtc(addLocalDays(today, -2), '00:00').toISOString(),
    romeToUtc(addLocalDays(today, 31), '00:00').toISOString(),
  );

export function toLite(x: Shift): ShiftLite {
  return {
    id: x.id,
    projectId: x.project_id,
    startsAt: new Date(x.starts_at),
    endsAt: new Date(x.ends_at),
    requiresK9: x.requires_k9,
    assignments: x.assignments.map((a) => ({ profileId: a.profile_id, dogId: a.dog_id })),
  };
}

export interface ShiftDetail {
  data: ShiftData;
  shift: Shift;
  history: { at: string; action: string; text: string | null }[];
  entry: { clock_in_at: string; clock_out_at: string | null; out_of_zone: boolean } | null;
  /** entrate fuori zona del turno (il TL le vede tutte, RLS) */
  ozCount: number;
}
/** M-03: il turno, i turni vicini per gli avvisi, la cronologia (R-90) e la mia timbratura. */
export async function loadShiftDetail(id: string, me: string): Promise<ShiftDetail | null> {
  const one = check(await supabase.from('shifts').select('starts_at, ends_at').eq('id', id).maybeSingle()) as {
    starts_at: string;
    ends_at: string;
  } | null;
  if (!one) return null;
  const day = 86_400_000;
  const data = await loadShifts(
    new Date(Date.parse(one.starts_at) - 2 * day).toISOString(),
    new Date(Date.parse(one.ends_at) + 2 * day).toISOString(),
  );
  const shift = data.shifts.find((s) => s.id === id);
  if (!shift) return null;
  const [h, e] = await Promise.all([
    supabase.rpc('shift_history', { p_shift_id: id }),
    supabase.from('time_entries').select('profile_id, clock_in_at, clock_out_at, out_of_zone').eq('shift_id', id),
  ]);
  const history = h.error ? [] : ((h.data as { data: ShiftDetail['history'] }).data ?? []);
  const entries = (e.data as ({ profile_id: string } & NonNullable<ShiftDetail['entry']>)[] | null) ?? [];
  return {
    data,
    shift,
    history,
    entry: entries.find((x) => x.profile_id === me) ?? null,
    ozCount: entries.filter((x) => x.out_of_zone).length,
  };
}

export class RpcError extends Error {
  constructor(
    public code: string,
    public detail: unknown,
  ) {
    super(code);
  }
}
async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    let detail: unknown;
    try {
      detail = error.details ? JSON.parse(error.details) : null;
    } catch {
      detail = error.details;
    }
    throw new RpcError(/^[A-Z_]+$/.test(error.message) ? error.message : 'INTERNAL', detail);
  }
  return (data as { data: T }).data;
}
export const saveShift = (draft: Record<string, unknown>, force: boolean) =>
  rpc<{ shift_id: string; forced_count: number; updated_at: string }>('save_shift', { p_draft: draft, p_force: force });
export const deleteShift = (id: string) => rpc<{ shift_id: string }>('delete_shift', { p_shift_id: id });
