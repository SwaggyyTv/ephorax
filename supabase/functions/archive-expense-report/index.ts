// archive-expense-report (07; 05 R-78; 04 archive_on_approve; D-04, D-29). T-31b, TC-106, TC-398.
// Una nota per chiamata: dal trigger archive_on_approve (pg_net con x-webhook-secret) o dal pannello con **Genera**
// (admin, aal2). Crea il PDF (riepilogo con intestazione e totali di R-76, poi una pagina per ogni scontrino, approvate e
// rifiutate) con i JPEG incorporati così come sono (_shared/pdf.ts), lo salva in `archives` con
// archive_path = '{yyyy-mm}/{profile_id}.pdf' e imposta archive_status = 'ready'. Rifiuta una nota non approved o purged.
// D-68: anche all'invio (nota sent) crea il PDF dell'invio, con tutte le righe e il loro totale, in
// '{yyyy-mm}/{profile_id}-inviata.pdf' (sent_pdf_path); il PDF finale, all'approvazione, lo cancella.
// I testi del file sono qui come negli altri export: le funzioni non leggono it.json (D-57).
import { AppError, handle, ok, requireAdmin, serviceClient } from '../_shared/admin.ts';
import { buildReportPdf, type ReceiptPage } from '../_shared/pdf.ts';
import { fromDatabase } from '../_shared/secret.ts';

const CAT: Record<string, string> = { fuel: 'Carburante', meals: 'Pasti', taxi: 'Taxi', hotel: 'Hotel', parking: 'Parcheggio', dog: 'Cane', other: 'Altro' };
const ST: Record<string, string> = { approved: 'Approvata', rejected: 'Rifiutata', sent: 'Inviata', draft: 'In compilazione' };
const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const money = (c: number) => `${Math.floor(c / 100).toLocaleString('it-IT')},${String(c % 100).padStart(2, '0')} €`;
const dmy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const romeDay = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
const code = (id: string) => id.slice(0, 8).toUpperCase();

interface Line {
  id: string;
  category: string;
  amount_cents: number;
  spent_on: string;
  vip_advance: boolean;
  status: string;
  receipt_path: string;
  project: { code_name: string } | null;
}

Deno.serve(
  handle(async (req, body) => {
    const db = serviceClient();
    if (!fromDatabase(req)) await requireAdmin(req, db);
    const id = body.report_id;
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) throw new AppError('VALIDATION');
    const { data: rep } = await db
      .from('expense_reports')
      .select('id, profile_id, period_month, status, archive_status, sent_at, sent_pdf_path, decided_at, person:profiles!expense_reports_profile_id_fkey(full_name:legal_name), approver:profiles!expense_reports_decided_by_fkey(full_name:legal_name)')
      .eq('id', id)
      .maybeSingle();
    if (!rep) throw new AppError('NOT_FOUND');
    const r = rep as unknown as {
      id: string;
      profile_id: string;
      period_month: string;
      status: string;
      archive_status: string;
      sent_at: string | null;
      sent_pdf_path: string | null;
      decided_at: string | null;
      person: { full_name: string } | null;
      approver: { full_name: string } | null;
    };
    const sent = r.status === 'sent';
    if (!(sent || r.status === 'approved') || r.archive_status === 'purged') throw new AppError('INVALID_STATE');
    const { data: rows, error } = await db
      .from('expenses')
      .select('id, category, amount_cents, spent_on, vip_advance, status, receipt_path, project:projects(code_name)')
      .eq('report_id', id)
      .order('spent_on')
      .order('created_at');
    if (error) throw new Error(error.message);
    const lines = rows as unknown as Line[];
    const month = `${MONTHS[Number(r.period_month.slice(5, 7)) - 1]} ${r.period_month.slice(0, 4)}`;
    // nota inviata: ancora nessuna decisione, i totali sono di tutte le righe (D-68)
    const approved = sent ? lines : lines.filter((l) => l.status === 'approved');
    const sum = (f: (l: Line) => boolean) => approved.filter(f).reduce((s, l) => s + l.amount_cents, 0);
    const header = [
      `Nota spese di ${r.person?.full_name ?? ''}, ${month}`,
      sent && r.sent_at ? `inviata il ${dmy(romeDay(r.sent_at))}` : '',
      !sent && r.decided_at ? `approvata il ${dmy(romeDay(r.decided_at))}` : '',
      !sent && r.approver?.full_name ? `da ${r.approver.full_name}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    // una pagina per ogni scontrino, approvate e rifiutate (R-78); i file mancanti si saltano
    const pages: ReceiptPage[] = [];
    for (const l of lines) {
      const f = await db.storage.from('receipts').download(l.receipt_path);
      if (f.error || !f.data) continue;
      pages.push({
        jpeg: new Uint8Array(await f.data.arrayBuffer()),
        caption: [ST[l.status] ?? l.status, code(l.id), dmy(l.spent_on), money(l.amount_cents), CAT[l.category] ?? l.category, l.project?.code_name ?? ''].filter(Boolean).join(' · '),
      });
    }
    const pdf = await buildReportPdf(
      {
        title: header,
        rows: lines.map((l) => ({ day: dmy(l.spent_on), category: CAT[l.category] ?? l.category, amount: money(l.amount_cents), vip: l.vip_advance, status: ST[l.status] ?? l.status })),
        totals: { reimburse: money(sum((l) => !l.vip_advance)), invoice: money(sum((l) => l.vip_advance)) },
      },
      pages,
    );
    const path = `${r.period_month.slice(0, 7)}/${r.profile_id}${sent ? '-inviata' : ''}.pdf`;
    const up = await db.storage.from('archives').upload(path, new Blob([pdf as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }), { upsert: true, contentType: 'application/pdf' });
    if (up.error) throw new Error(up.error.message);
    const patch = sent ? { sent_pdf_path: path } : { archive_status: 'ready', archive_path: path, sent_pdf_path: null };
    const { error: e2 } = await db.from('expense_reports').update(patch).eq('id', id);
    if (e2) throw new Error(e2.message);
    // il PDF dell'invio non serve più: quello finale lo sostituisce (D-68)
    if (!sent && r.sent_pdf_path) await db.storage.from('archives').remove([r.sent_pdf_path]);
    return ok({ report_id: id, archive_path: path, pages: pages.length + 1 });
  }),
);
