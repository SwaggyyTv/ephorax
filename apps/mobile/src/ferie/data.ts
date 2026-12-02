// Ferie (05 R-50…R-52; 08 M-19, M-25). Lettura via RLS; le azioni passano dalle RPC di 07. T-20.
import { supabase } from '../supabase';

export interface Leave {
  id: string;
  profile_id: string;
  start_date: string;
  end_date: string;
  note: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  cancelled_by: string | null;
  cancel_reason: string | null;
  profile?: { full_name: string } | null;
}

const COLS = 'id, profile_id, start_date, end_date, note, status, cancelled_by, cancel_reason';

export async function loadMyLeaves(me: string): Promise<Leave[]> {
  const { data, error } = await supabase
    .from('leave_requests')
    .select(COLS)
    .eq('profile_id', me)
    .order('start_date', { ascending: false });
  if (error) throw error;
  return data as Leave[];
}

/** M-25: richieste in attesa con il numero di turni della persona in quei giorni (R-51). */
export async function loadPendingLeaves(): Promise<(Leave & { shifts: number })[]> {
  const { data, error } = await supabase
    .from('leave_requests')
    .select(`${COLS}, profile:profiles!leave_requests_profile_id_fkey(full_name)`)
    .eq('status', 'pending')
    .order('start_date');
  if (error) throw error;
  const rows = data as unknown as Leave[];
  if (!rows.length) return [];
  const a = await supabase
    .from('shift_assignments')
    .select('profile_id, shift:shifts!inner(starts_at, deleted_at)')
    .in('profile_id', [...new Set(rows.map((r) => r.profile_id))])
    .is('shift.deleted_at', null);
  if (a.error) throw a.error;
  const assigns = a.data as unknown as { profile_id: string; shift: { starts_at: string } }[];
  const day = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
  return rows.map((r) => ({
    ...r,
    shifts: assigns.filter(
      (x) =>
        x.profile_id === r.profile_id && day(x.shift.starts_at) >= r.start_date && day(x.shift.starts_at) <= r.end_date,
    ).length,
  }));
}

export const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
