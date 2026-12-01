// Dati della scheda Servizio del TL (08 M-09): turno corrente e richieste di fine turno in attesa (R-30). Il resto
// della scheda (numeri, fuori zona, team, Termina servizio) arriva con T-19. T-18.
import { supabase } from '../supabase';

export interface EndRequest {
  entryId: string;
  name: string;
  requestedAt: string;
  workedMin: number;
}
export interface ServiceData {
  shiftId: string;
  project: string;
  status: 'not_open' | 'open' | 'closed';
  requests: EndRequest[];
}

type EntryRow = {
  id: string;
  clock_in_at: string;
  end_requested_at: string;
  profile: { full_name: string } | null;
  breaks: { started_at: string; ended_at: string | null }[];
};

export async function loadService(shiftId: string): Promise<ServiceData> {
  const [s, e] = await Promise.all([
    supabase.from('shifts').select('id, service_status, project:projects(code_name)').eq('id', shiftId).single(),
    supabase
      .from('time_entries')
      .select('id, clock_in_at, end_requested_at, profile:profiles(full_name), breaks(started_at, ended_at)')
      .eq('shift_id', shiftId)
      .is('clock_out_at', null)
      .not('end_requested_at', 'is', null)
      .order('end_requested_at'),
  ]);
  if (s.error) throw s.error;
  if (e.error) throw e.error;
  const sh = s.data as unknown as { id: string; service_status: ServiceData['status']; project: { code_name: string } };
  return {
    shiftId: sh.id,
    project: sh.project.code_name,
    status: sh.service_status,
    requests: ((e.data ?? []) as unknown as EntryRow[]).map((r) => {
      const end = Date.parse(r.end_requested_at);
      // ore lavorate fino alla richiesta, senza le pause (R-02)
      const paused = r.breaks.reduce(
        (sum, b) =>
          sum + Math.max(0, Math.min(b.ended_at ? Date.parse(b.ended_at) : end, end) - Date.parse(b.started_at)),
        0,
      );
      return {
        entryId: r.id,
        name: r.profile?.full_name ?? '',
        requestedAt: r.end_requested_at,
        workedMin: Math.max(0, (end - Date.parse(r.clock_in_at) - paused) / 60_000),
      };
    }),
  };
}
