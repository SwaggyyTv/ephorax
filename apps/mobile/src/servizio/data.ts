// Dati della scheda Servizio del TL (08 M-09): numeri, fuori zona da risolvere (R-36), richieste di fine (R-30), team
// con lo stato di ognuno. Via RLS (il TL vede le timbrature del suo turno). T-18, T-19.
import { supabase } from '../supabase';

export type MemberState = 'in_service' | 'end_requested' | 'out_of_zone' | 'on_break' | 'out' | 'not_yet';

export interface EndRequest {
  entryId: string;
  name: string;
  requestedAt: string;
  workedMin: number;
}
export interface OzCase {
  entryId: string;
  profileId: string;
  name: string;
  clockInAt: string;
  distance: number | null;
  mocked: boolean;
  mine: boolean;
}
export interface Member {
  profileId: string;
  name: string;
  dog: string | null;
  isTl: boolean;
  entryId: string | null;
  clockInAt: string | null;
  clockOutAt: string | null;
  endRequestedAt: string | null;
  workedMin: number;
  state: MemberState;
}
export interface ServiceData {
  shiftId: string;
  project: string;
  status: 'not_open' | 'open' | 'closed';
  endsAt: string;
  openedAt: string | null;
  reportOwnerId: string | null;
  requests: EndRequest[];
  oz: OzCase[];
  team: Member[];
  inService: number;
  clocked: number;
  /** "da gestire": fuori zona che il TL può risolvere + richieste di fine */
  toHandle: number;
}

type ShiftRow = {
  id: string;
  ends_at: string;
  service_status: ServiceData['status'];
  service_opened_at: string | null;
  report_owner_id: string | null;
  project: { code_name: string };
  assignments: {
    profile_id: string;
    is_team_leader: boolean;
    profile: { full_name: string } | null;
    dog: { name: string } | null;
  }[];
};
type EntryRow = {
  id: string;
  profile_id: string;
  clock_in_at: string;
  clock_out_at: string | null;
  end_requested_at: string | null;
  out_of_zone: boolean;
  clock_in_distance_m: number | null;
  mock_location: boolean;
  breaks: { started_at: string; ended_at: string | null }[];
};

function workedMin(e: EntryRow, now: number): number {
  const end = e.clock_out_at ? Date.parse(e.clock_out_at) : e.end_requested_at ? Date.parse(e.end_requested_at) : now;
  const paused = e.breaks.reduce(
    (s, b) => s + Math.max(0, Math.min(b.ended_at ? Date.parse(b.ended_at) : end, end) - Date.parse(b.started_at)),
    0,
  );
  return Math.max(0, (end - Date.parse(e.clock_in_at) - paused) / 60_000);
}

export async function loadService(shiftId: string, me: string, now = Date.now()): Promise<ServiceData> {
  const [s, e] = await Promise.all([
    supabase
      .from('shifts')
      .select(
        'id, ends_at, service_status, service_opened_at, report_owner_id, project:projects(code_name), assignments:shift_assignments(profile_id, is_team_leader, profile:profiles(full_name), dog:dogs(name))',
      )
      .eq('id', shiftId)
      .single(),
    supabase
      .from('time_entries')
      .select(
        'id, profile_id, clock_in_at, clock_out_at, end_requested_at, out_of_zone, clock_in_distance_m, mock_location, breaks(started_at, ended_at)',
      )
      .eq('shift_id', shiftId),
  ]);
  if (s.error) throw s.error;
  if (e.error) throw e.error;
  const sh = s.data as unknown as ShiftRow;
  const entries = (e.data ?? []) as unknown as EntryRow[];
  const nameOf = (id: string) => sh.assignments.find((a) => a.profile_id === id)?.profile?.full_name ?? '';
  const open = entries.filter((x) => !x.clock_out_at);

  const requests = open
    .filter((x) => x.end_requested_at)
    .sort((a, b) => Date.parse(a.end_requested_at!) - Date.parse(b.end_requested_at!))
    .map((x) => ({
      entryId: x.id,
      name: nameOf(x.profile_id),
      requestedAt: x.end_requested_at!,
      workedMin: workedMin(x, now),
    }));
  const oz = entries
    .filter((x) => x.out_of_zone)
    .map((x) => ({
      entryId: x.id,
      profileId: x.profile_id,
      name: nameOf(x.profile_id),
      clockInAt: x.clock_in_at,
      distance: x.clock_in_distance_m,
      mocked: x.mock_location,
      mine: x.profile_id === me,
    }));
  const team: Member[] = sh.assignments
    .map((a) => {
      const x = entries.find((y) => y.profile_id === a.profile_id) ?? null;
      const state: MemberState = !x
        ? 'not_yet'
        : x.clock_out_at
          ? 'out'
          : x.end_requested_at
            ? 'end_requested'
            : x.out_of_zone
              ? 'out_of_zone'
              : x.breaks.some((b) => !b.ended_at)
                ? 'on_break'
                : 'in_service';
      return {
        profileId: a.profile_id,
        name: a.profile?.full_name ?? '',
        dog: a.dog?.name ?? null,
        isTl: a.is_team_leader,
        entryId: x?.id ?? null,
        clockInAt: x?.clock_in_at ?? null,
        clockOutAt: x?.clock_out_at ?? null,
        endRequestedAt: x?.end_requested_at ?? null,
        workedMin: x ? workedMin(x, now) : 0,
        state,
      };
    })
    .sort((a, b) => Number(b.isTl) - Number(a.isTl) || a.name.localeCompare(b.name));
  return {
    shiftId: sh.id,
    project: sh.project.code_name,
    status: sh.service_status,
    endsAt: sh.ends_at,
    openedAt: sh.service_opened_at,
    reportOwnerId: sh.report_owner_id,
    requests,
    oz,
    team,
    inService: open.length,
    clocked: entries.length,
    toHandle: oz.filter((o) => !o.mine).length + requests.length,
  };
}

export const serviceKey = (shiftId: string | null) => ['servizio', shiftId] as const;
