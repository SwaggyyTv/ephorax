// Note spese da decidere dal telefono (08 M-25, M-26; 05 R-75, R-76, R-77). Lettura via RLS (admin vede tutte le note),
// azioni dalle RPC di 07: decide_expense_report e nudge_expense_report. Lo scontrino si vede con un URL firmato di 10
// minuti (07 "Vedere lo scontrino"). T-31.
import { formatRome } from '@ephorax/shared';
import { supabase } from '../supabase';
import { monthOf, type ExpenseStatus, type ReportStatus } from './data';

export interface QueueReport {
  id: string;
  profile_id: string;
  period_month: string;
  status: ReportStatus;
  sent_at: string | null;
  name: string;
  count: number;
  total: number;
}

type Raw = {
  id: string;
  profile_id: string;
  period_month: string;
  status: ReportStatus;
  sent_at: string | null;
  person: { full_name: string } | null;
  expenses: { amount_cents: number }[];
};
const shape = (r: Raw): QueueReport => ({
  id: r.id,
  profile_id: r.profile_id,
  period_month: r.period_month,
  status: r.status,
  sent_at: r.sent_at,
  name: r.person?.full_name ?? '',
  count: r.expenses.length,
  total: r.expenses.reduce((s, e) => s + e.amount_cents, 0),
});
const SELECT =
  'id, profile_id, period_month, status, sent_at, person:profiles!expense_reports_profile_id_fkey(full_name), expenses(amount_cents)';

/** M-25: note inviate (da decidere) e note in bozza con righe dei mesi fino a quello corrente (R-77), non le proprie. */
export async function loadExpenseQueue(me: string, now: Date): Promise<{ sent: QueueReport[]; drafts: QueueReport[] }> {
  const { data, error } = await supabase
    .from('expense_reports')
    .select(SELECT)
    .in('status', ['sent', 'draft'])
    .lte('period_month', monthOf(now))
    .order('period_month');
  if (error) throw error;
  const all = (data as unknown as Raw[]).map(shape);
  return {
    sent: all.filter((r) => r.status === 'sent'),
    drafts: all.filter((r) => r.status === 'draft' && r.count > 0 && r.profile_id !== me),
  };
}

export interface DecideRow {
  id: string;
  category: string;
  amount_cents: number;
  spent_on: string;
  vip_advance: boolean;
  status: ExpenseStatus;
  receipt_path: string;
  receipt_deleted_at: string | null;
  project: { code_name: string } | null;
}

/** M-26: la nota con le righe. */
export async function loadDecision(id: string): Promise<{ report: QueueReport; rows: DecideRow[] }> {
  const r = await supabase.from('expense_reports').select(SELECT).eq('id', id).single();
  if (r.error) throw r.error;
  const e = await supabase
    .from('expenses')
    .select(
      'id, category, amount_cents, spent_on, vip_advance, status, receipt_path, receipt_deleted_at, project:projects(code_name)',
    )
    .eq('report_id', id)
    .order('spent_on')
    .order('created_at');
  if (e.error) throw e.error;
  return { report: shape(r.data as unknown as Raw), rows: e.data as unknown as DecideRow[] };
}

/** 07: URL firmato di 10 minuti; null se il file non c'è più (archiviato, R-78). */
export async function receiptUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from('receipts').createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
}

/** R-76 sulle righe spuntate: da rimborsare (non VIP) e da fatturare al VIP. */
export function selectedTotals(rows: DecideRow[], on: Set<string>) {
  const sel = rows.filter((r) => on.has(r.id));
  const sum = (f: (r: DecideRow) => boolean) => sel.filter(f).reduce((s, r) => s + r.amount_cents, 0);
  return { selected: sum(() => true), reimburse: sum((r) => !r.vip_advance), invoice: sum((r) => r.vip_advance) };
}

export const sentDay = (iso: string | null) => (iso ? formatRome(new Date(iso), 'd MMMM') : '');
