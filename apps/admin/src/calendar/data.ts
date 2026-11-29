// Dati del Calendario (09 A-02, A-03, A-04). Letture con la sessione dell'admin (RLS); scritture solo con le RPC
// save_shift, delete_shift, check_conflicts (07). Gli avvisi mentre si compila vengono da conflicts() (R-11) con il
// contesto caricato qui; prima di salvare decide il server. T-14.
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
  override_radius_m: number | null;
  assignments: Assignment[];
}
export interface Project {
  id: string;
  code_name: string;
  color: 'blue' | 'purple' | 'pink' | 'sand' | 'sage';
  project_type: string;
  location_name: string;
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
  certs: { cert_code: string; expires_on: string | null }[];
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
export interface CalendarData {
  shifts: Shift[];
  projects: Project[];
  people: Person[];
  dogs: Dog[];
  leaves: Leave[];
  ctx: ConflictContext;
}

const SHIFT = 'id, project_id, starts_at, ends_at, is_open_ended, requires_k9, kind, notes, service_status, updated_at, tl_report_notes, override_location_name, override_radius_m, assignments:shift_assignments(profile_id, dog_id, is_team_leader)';

/** Settimana da lunedì `monday` (giorno locale). Si caricano anche due giorni prima e dopo: turni oltre la mezzanotte
 *  e avvisi di riposo (R-11) guardano i turni vicini. */
export async function loadCalendar(monday: string): Promise<CalendarData> {
  const sb = supabase();
  const from = romeToUtc(addLocalDays(monday, -2), '00:00').toISOString();
  const to = romeToUtc(addLocalDays(monday, 9), '00:00').toISOString();
  const [s, p, pe, d, l, req, ct, st] = await Promise.all([
    sb.from('shifts').select(SHIFT).is('deleted_at', null).lt('starts_at', to).gt('ends_at', from).order('starts_at'),
    sb.from('projects').select('id, code_name, color, project_type, location_name, radius_m, active').order('code_name'),
    sb.from('profiles').select('id, full_name, system_role, works_shifts, is_k9, active, certs:operator_certifications(cert_code, expires_on)').order('full_name'),
    sb.from('dogs').select('id, name, status, ownership, owner_id, active').order('name'),
    sb.from('leave_requests').select('profile_id, start_date, end_date, status').in('status', ['approved', 'pending']),
    sb.from('project_type_requirements').select('project_type, cert_code'),
    sb.from('certification_types').select('code, label_it'),
    sb.from('settings').select('key, value').in('key', ['rest_min_minutes', 'cert_expiry_warning_days']),
  ]);
  for (const r of [s, p, pe, d, l, req, ct, st]) if (r.error) throw r.error;
  const shifts = s.data as unknown as Shift[];
  const projects = p.data as Project[];
  const people = pe.data as unknown as Person[];
  const dogs = d.data as Dog[];
  const leaves = l.data as Leave[];
  const settings = Object.fromEntries((st.data as { key: string; value: number }[]).map((x) => [x.key, Number(x.value)]));
  const requirements: Record<string, string[]> = {};
  for (const r of req.data as { project_type: string; cert_code: string }[]) (requirements[r.project_type] ??= []).push(r.cert_code);
  const ctx: ConflictContext = {
    shifts: shifts.map(toLite),
    profiles: Object.fromEntries(
      people.map((x) => [x.id, { name: x.full_name, isK9: x.is_k9, certs: x.certs.map((c) => ({ code: c.cert_code, expiresOn: c.expires_on })) }]),
    ),
    dogs: Object.fromEntries(dogs.map((x) => [x.id, { name: x.name, status: x.status, ownerId: x.owner_id }])),
    leaves: leaves.map((x) => ({ profileId: x.profile_id, startDate: x.start_date, endDate: x.end_date, status: x.status })),
    projects: Object.fromEntries(projects.map((x) => [x.id, { name: x.code_name, typeCode: x.project_type }])),
    requirements,
    certLabels: Object.fromEntries((ct.data as { code: string; label_it: string }[]).map((x) => [x.code, x.label_it])),
    settings: { restMinMinutes: settings.rest_min_minutes ?? 660, certWarnDays: settings.cert_expiry_warning_days ?? 30 },
  };
  return { shifts, projects, people, dogs, leaves, ctx };
}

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

export interface HistoryRow {
  at: string;
  action: string;
  text: string | null;
}
export async function loadHistory(shiftId: string): Promise<HistoryRow[]> {
  const { data, error } = await supabase().rpc('shift_history', { p_shift_id: shiftId });
  if (error) throw error;
  return (data as { data: HistoryRow[] }).data;
}

/** Entrate dei presenti sul turno (A-03: "Entrata 07:31" / "Non ancora" / "fuori zona"). */
export async function loadEntries(shiftId: string): Promise<{ profile_id: string; clock_in_at: string; out_of_zone: boolean }[]> {
  const { data, error } = await supabase().from('time_entries').select('profile_id, clock_in_at, out_of_zone').eq('shift_id', shiftId);
  if (error) throw error;
  return data as { profile_id: string; clock_in_at: string; out_of_zone: boolean }[];
}

/** Chi ha modificato per ultimo il turno (A-04, STALE: "modificato da {nome}"). */
export async function lastEditor(shiftId: string): Promise<string | null> {
  const { data } = await supabase()
    .from('audit_log')
    .select('actor:profiles(full_name)')
    .eq('entity', 'shifts')
    .eq('entity_id', shiftId)
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as { actor: { full_name: string } | null } | null)?.actor?.full_name ?? null;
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
  const { data, error } = await supabase().rpc(fn, args);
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
