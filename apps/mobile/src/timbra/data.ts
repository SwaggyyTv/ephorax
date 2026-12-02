// Dati di Timbra (08 M-05): turno corrente (R-20), luogo (R-22), TL, la mia timbratura con le pause. Azioni con le RPC
// punch_in, start_break, end_break, request_end (07) dalla coda (src/offline, T-17). T-16, T-18.
import { loadCurrent } from '../current';
import { kv } from '../offline/db';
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
  /** M-05: notifica end_denied del TL non ancora letta, per questo turno (R-30, T-18) */
  denied?: boolean;
  /** R-31: altri ancora in servizio sullo stesso turno (per il TL: Fine turno chiude il servizio solo se è solo) */
  othersInService?: number;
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
    const rows = ((data ?? []) as unknown as { shifts: { starts_at: string; project: { code_name: string } } }[]).map(
      (r) => r.shifts,
    );
    rows.sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
    return {
      shift: null,
      entry: null,
      next: rows[0] ? { project: rows[0].project.code_name, starts_at: rows[0].starts_at } : null,
    };
  }
  const [s, e, d, o] = await Promise.all([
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
    supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('profile_id', me)
      .eq('kind', 'end_denied')
      .is('read_at', null)
      .eq('payload->>shift_id', cur.currentShiftId),
    supabase
      .from('time_entries')
      .select('id', { count: 'exact', head: true })
      .eq('shift_id', cur.currentShiftId)
      .neq('profile_id', me)
      .is('clock_out_at', null),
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
    denied: (d.count ?? 0) > 0,
    othersInService: o.count ?? 0,
  };
}

/** Query di Timbra: dal server, e senza rete l'ultima lettura salvata (12: luogo e turno in cache, anche dopo una
 * ricarica della PWA). Si carica già all'accesso, così c'è anche se la rete cade subito dopo (T-17). */
export const timbraKey = (me: string) => ['timbra', me] as const;
export async function timbraQuery(me: string): Promise<TimbraData> {
  try {
    const d = await loadTimbra(me);
    void kv.set(`timbra:${me}`, JSON.stringify(d));
    return d;
  } catch (x) {
    const cached = await kv.get(`timbra:${me}`);
    if (cached) return JSON.parse(cached) as TimbraData;
    throw x;
  }
}
