// Dati di Timbra (08 M-05): turno corrente (R-20), luogo (R-22), TL, la mia timbratura con le pause. Azioni con le RPC
// punch_in, start_break, end_break (07). La coda offline arriva con T-17. T-16.
import { loadCurrent } from '../current';
import { newOpId } from '../ids';
import { supabase } from '../supabase';

export interface TimbraShift {
  id: string;
  starts_at: string;
  ends_at: string;
  is_open_ended: boolean;
  service_status: 'not_open' | 'open' | 'closed';
  project: string;
  place: { name: string; lat: number; lng: number; radius: number };
  tl: { id: string; name: string } | null;
}
export interface TimbraEntry {
  id: string;
  clock_in_at: string;
  clock_out_at: string | null;
  out_of_zone: boolean;
  end_requested_at: string | null;
  closed_by: 'self' | 'team_leader' | 'admin' | null;
  breaks: { started_at: string; ended_at: string | null }[];
}
export interface TimbraData {
  shift: TimbraShift | null;
  entry: TimbraEntry | null;
  next: { project: string; starts_at: string } | null;
}

type ShiftRow = {
  id: string;
  starts_at: string;
  ends_at: string;
  is_open_ended: boolean;
  service_status: TimbraShift['service_status'];
  override_location_name: string | null;
  override_lat: number | null;
  override_lng: number | null;
  override_radius_m: number | null;
  project: { code_name: string; location_name: string; lat: number; lng: number; radius_m: number };
  assignments: { profile_id: string; is_team_leader: boolean; profile: { full_name: string } | null }[];
};

export async function loadTimbra(me: string): Promise<TimbraData> {
  const cur = await loadCurrent(me);
  if (!cur.currentShiftId) {
    const { data } = await supabase
      .from('shift_assignments')
      .select('shifts!inner(starts_at, deleted_at, project:projects(code_name))')
      .eq('profile_id', me)
      .is('shifts.deleted_at', null)
      .gt('shifts.starts_at', new Date().toISOString());
    const rows = ((data ?? []) as unknown as { shifts: { starts_at: string; project: { code_name: string } } }[]).map((r) => r.shifts);
    rows.sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
    return { shift: null, entry: null, next: rows[0] ? { project: rows[0].project.code_name, starts_at: rows[0].starts_at } : null };
  }
  const [s, e] = await Promise.all([
    supabase
      .from('shifts')
      .select(
        'id, starts_at, ends_at, is_open_ended, service_status, override_location_name, override_lat, override_lng, override_radius_m, project:projects(code_name, location_name, lat, lng, radius_m), assignments:shift_assignments(profile_id, is_team_leader, profile:profiles(full_name))',
      )
      .eq('id', cur.currentShiftId)
      .single(),
    supabase
      .from('time_entries')
      .select('id, clock_in_at, clock_out_at, out_of_zone, end_requested_at, closed_by, breaks(started_at, ended_at)')
      .eq('shift_id', cur.currentShiftId)
      .eq('profile_id', me)
      .maybeSingle(),
  ]);
  if (s.error) throw s.error;
  const r = s.data as unknown as ShiftRow;
  const tl = r.assignments.find((a) => a.is_team_leader);
  return {
    shift: {
      id: r.id,
      starts_at: r.starts_at,
      ends_at: r.ends_at,
      is_open_ended: r.is_open_ended,
      service_status: r.service_status,
      project: r.project.code_name,
      place: {
        name: r.override_location_name ?? r.project.location_name,
        lat: r.override_lat ?? r.project.lat,
        lng: r.override_lng ?? r.project.lng,
        radius: r.override_radius_m ?? r.project.radius_m,
      },
      tl: tl ? { id: tl.profile_id, name: tl.profile?.full_name ?? '' } : null,
    },
    entry: (e.data as TimbraEntry | null) ?? null,
    next: null,
  };
}

export class RpcError extends Error {
  constructor(
    public code: string,
    public detail: Record<string, unknown> | null,
  ) {
    super(code);
  }
}
async function call(fn: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    let detail: Record<string, unknown> | null;
    try {
      detail = error.details ? (JSON.parse(error.details) as Record<string, unknown>) : null;
    } catch {
      detail = null;
    }
    throw new RpcError(/^[A-Z_]+$/.test(error.message) ? error.message : 'INTERNAL', detail);
  }
  return (data as { data: Record<string, unknown> }).data;
}

/** Azione online: device_at = ora della pressione, device_now = ora dell'invio (R-26). */
export function punchIn(shiftId: string, at: Date, fix: { lat: number; lng: number; accuracy: number; mocked?: boolean } | null, confirm: boolean) {
  return call('punch_in', {
    p_client_op_id: newOpId(),
    p_shift_id: shiftId,
    p_device_at: at.toISOString(),
    p_device_now: new Date().toISOString(),
    p_lat: fix?.lat ?? null,
    p_lng: fix?.lng ?? null,
    p_accuracy_m: fix?.accuracy ?? null,
    p_confirm_out_of_zone: confirm,
    p_mocked: fix?.mocked ?? false,
    p_offline: false,
  });
}
export function breakAction(rpc: 'start_break' | 'end_break', shiftId: string, at: Date) {
  return call(rpc, { p_client_op_id: newOpId(), p_shift_id: shiftId, p_device_at: at.toISOString(), p_device_now: new Date().toISOString(), p_offline: false });
}
