// Turno corrente (R-20), TL del turno corrente (08 Navigazione) e timbratura aperta (R-27), via RLS.
import { useQuery } from '@tanstack/react-query';
import { currentAssignment, type AssignmentLite } from './nav';
import { supabase } from './supabase';

export interface CurrentInfo {
  hasOpenEntry: boolean;
  isTeamLeader: boolean;
  currentShiftId: string | null;
}

export async function loadCurrent(profileId: string, now = new Date()): Promise<CurrentInfo> {
  const [{ data: open, error: e1 }, { data: rows, error: e2 }] = await Promise.all([
    supabase.from('time_entries').select('shift_id').eq('profile_id', profileId).is('clock_out_at', null).limit(1),
    supabase
      .from('shift_assignments')
      .select('is_team_leader, shifts!inner(id, starts_at, ends_at, deleted_at, service_status)')
      .eq('profile_id', profileId),
  ]);
  if (e1 || e2) throw e1 ?? e2;
  const openShiftId = (open?.[0] as { shift_id: string } | undefined)?.shift_id ?? null;
  type Row = {
    is_team_leader: boolean;
    shifts: {
      id: string;
      starts_at: string;
      ends_at: string;
      deleted_at: string | null;
      service_status: 'not_open' | 'open' | 'closed';
    };
  };
  const list: AssignmentLite[] = ((rows ?? []) as unknown as Row[]).map((r) => ({
    isTeamLeader: r.is_team_leader,
    shift: {
      id: r.shifts.id,
      startsAt: new Date(r.shifts.starts_at),
      endsAt: new Date(r.shifts.ends_at),
      deletedAt: r.shifts.deleted_at ? new Date(r.shifts.deleted_at) : null,
      serviceStatus: r.shifts.service_status,
    },
  }));
  const cur = currentAssignment(list, openShiftId, now);
  return {
    hasOpenEntry: !!openShiftId,
    isTeamLeader: !!cur && cur.isTeamLeader && cur.shift.serviceStatus !== 'closed',
    currentShiftId: cur?.shift.id ?? null,
  };
}

export function useCurrent(profileId: string | undefined) {
  return useQuery({
    queryKey: ['current', profileId],
    queryFn: () => loadCurrent(profileId!),
    enabled: !!profileId,
    refetchInterval: 60_000,
  });
}
