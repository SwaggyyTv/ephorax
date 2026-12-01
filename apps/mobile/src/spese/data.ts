// Note spese dal telefono (05 R-70…R-74; 08 M-13, M-14). Lettura via RLS (nota, righe, solleciti, turni); le azioni
// passano dalle RPC di 07 (add_expense dalla coda, delete_expense, send_expense_report, reopen_expense_report). T-30.
import { formatRome, romeToUtc } from '@ephorax/shared';
import { supabase } from '../supabase';

export type ReportStatus = 'draft' | 'sent' | 'approved' | 'rejected';
export type ExpenseStatus = ReportStatus;

export interface Expense {
  id: string;
  category: string;
  amount_cents: number;
  spent_on: string;
  vip_advance: boolean;
  status: ExpenseStatus;
  receipt_path: string;
  note: string | null;
  project: { code_name: string } | null;
}

export interface Report {
  id: string;
  period_month: string;
  status: ReportStatus;
  sent_at: string | null;
  rejection_reason: string | null;
  last_nudged_at: string | null;
}

export interface Nudge {
  id: string;
  created_at: string;
  admin: string;
}

/** Mese locale di Roma ('2026-11-01') di un istante (R-70). */
export const monthOf = (at: Date) => `${formatRome(at, 'yyyy-MM')}-01`;
/** '2026-11-01' + n mesi. */
export function addMonths(month: string, n: number): string {
  const d = new Date(`${month.slice(0, 7)}-01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7) + '-01';
}
/** Nome del mese: 'novembre'. */
export const monthName = (month: string) => formatRome(romeToUtc(month, '12:00'), 'MMMM');
/** R-74: ultimo giorno del mese, '2026-11-30'. */
export const lastDay = (month: string) => {
  const d = new Date(`${addMonths(month, 1)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};
/** R-74: la nota si invia dall'ultimo giorno del mese (giorno locale di Roma) in poi. */
export const canSendOn = (month: string, now: Date) => formatRome(now, 'yyyy-MM-dd') >= lastDay(month);

export async function loadMonth(me: string, month: string): Promise<{ report: Report | null; expenses: Expense[] }> {
  const r = await supabase
    .from('expense_reports')
    .select('id, period_month, status, sent_at, rejection_reason, last_nudged_at')
    .eq('profile_id', me)
    .eq('period_month', month)
    .maybeSingle();
  if (r.error) throw r.error;
  const report = (r.data as Report | null) ?? null;
  if (!report) return { report: null, expenses: [] };
  const e = await supabase
    .from('expenses')
    .select(
      'id, category, amount_cents, spent_on, vip_advance, status, receipt_path, note, project:projects(code_name)',
    )
    .eq('report_id', report.id)
    .order('spent_on', { ascending: false })
    .order('created_at', { ascending: false });
  if (e.error) throw e.error;
  return { report, expenses: e.data as unknown as Expense[] };
}

/** M-13 riquadro Sollecito: le notifiche expense_nudge di quel mese (R-77). */
export async function loadNudges(me: string, month: string): Promise<Nudge[]> {
  const { data, error } = await supabase
    .from('notifications')
    .select('id, created_at, payload')
    .eq('profile_id', me)
    .eq('kind', 'expense_nudge')
    .order('created_at', { ascending: false });
  if (error) throw error;
  const key = month.slice(0, 7);
  const name = monthName(month);
  type Row = { id: string; created_at: string; payload: { admin?: string; month?: string; month_key?: string } };
  return (data as Row[])
    .filter((n) => n.payload.month_key === key || n.payload.month === key || n.payload.month?.startsWith(name))
    .map((n) => ({ id: n.id, created_at: n.created_at, admin: n.payload.admin ?? '' }));
}

export interface ExpenseContext {
  /** R-72: timbratura aperta adesso → turno e progetto collegati in automatico. */
  active: { shiftId: string; project: string } | null;
  /** Progetti dei miei turni degli ultimi 31 giorni (R-72). */
  projects: { id: string; code_name: string }[];
}

export async function loadExpenseContext(me: string, now: Date): Promise<ExpenseContext> {
  const open = await supabase
    .from('time_entries')
    .select('shift_id, shift:shifts!inner(project:projects(code_name))')
    .eq('profile_id', me)
    .is('clock_out_at', null)
    .limit(1);
  if (open.error) throw open.error;
  type O = { shift_id: string; shift: { project: { code_name: string } | null } };
  const o = (open.data as unknown as O[])[0];
  const since = new Date(now.getTime() - 31 * 86_400_000).toISOString();
  const a = await supabase
    .from('shift_assignments')
    .select('shift:shifts!inner(starts_at, deleted_at, project:projects(id, code_name))')
    .eq('profile_id', me)
    .is('shift.deleted_at', null)
    .gte('shift.starts_at', since)
    .lte('shift.starts_at', now.toISOString());
  if (a.error) throw a.error;
  type A = { shift: { project: { id: string; code_name: string } | null } };
  const seen = new Map<string, string>();
  for (const r of a.data as unknown as A[])
    if (r.shift.project) seen.set(r.shift.project.id, r.shift.project.code_name);
  return {
    active: o ? { shiftId: o.shift_id, project: o.shift.project?.code_name ?? '' } : null,
    projects: [...seen]
      .map(([id, code_name]) => ({ id, code_name }))
      .sort((x, y) => x.code_name.localeCompare(y.code_name)),
  };
}
