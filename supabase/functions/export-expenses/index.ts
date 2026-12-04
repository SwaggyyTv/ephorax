// export-expenses (07; 09 A-10; R-76; D-04). T-31, TC-394.
// Excel (exceljs) o PDF (pdf-lib) delle spese approvate di un mese, separate in "Da rimborsare" (vip_advance = false) e
// "Da fatturare al VIP" (vip_advance = true). Per ogni riga il codice dello scontrino e un link alla nota nel pannello
// (che richiede l'accesso), mai URL firmati (scadrebbero o girerebbero in un file condiviso). Solo admin con aal2.
// I testi del file sono qui come in export-hours: le funzioni non leggono it.json (D-57).
import ExcelJS from 'npm:exceljs@4.4.0';
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'npm:pdf-lib@1.17.1';
import { AppError, handle, requireAdmin, serviceClient } from '../_shared/admin.ts';

interface Line {
  id: string;
  report_id: string;
  category: string;
  amount_cents: number;
  spent_on: string;
  vip_advance: boolean;
  person: { full_name: string } | null;
  project: { code_name: string } | null;
}

const TXT = {
  title: 'Note spese approvate',
  month: 'Mese',
  reimburse: 'Da rimborsare',
  invoice: 'Da fatturare al VIP',
  operator: 'Operatore',
  day: 'Giorno',
  project: 'Progetto',
  category: 'Categoria',
  amount: 'Importo',
  code: 'Codice scontrino',
  link: 'Nota nel pannello',
  total: 'Totale',
  none: 'Nessuna spesa',
  cat: { fuel: 'Carburante', meals: 'Pasti', taxi: 'Taxi', hotel: 'Hotel', parking: 'Parcheggio', dog: 'Cane', other: 'Altro' } as Record<string, string>,
};
const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

const money = (c: number) => `${Math.floor(c / 100).toLocaleString('it-IT')},${String(c % 100).padStart(2, '0')} €`;
const dmy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
/** Codice dello scontrino: le prime 8 cifre dell'id della spesa (è anche il nome del file, 07). */
const code = (id: string) => id.slice(0, 8).toUpperCase();
const monthLabel = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

function groups(lines: Line[]) {
  const sorted = [...lines].sort((a, b) => (a.person?.full_name ?? '').localeCompare(b.person?.full_name ?? '') || a.spent_on.localeCompare(b.spent_on));
  const reimburse = sorted.filter((l) => !l.vip_advance);
  const invoice = sorted.filter((l) => l.vip_advance);
  const sum = (l: Line[]) => l.reduce((s, x) => s + x.amount_cents, 0);
  return [
    { title: TXT.reimburse, lines: reimburse, total: sum(reimburse) },
    { title: TXT.invoice, lines: invoice, total: sum(invoice) },
  ];
}

async function xlsx(lines: Line[], month: string, link: (l: Line) => string): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.title = `${TXT.title} ${monthLabel(month)}`;
  for (const g of groups(lines)) {
    const ws = wb.addWorksheet(g.title);
    // riga 1: titolo della sezione (anche nel nome del foglio); riga 2: intestazioni (TC-394)
    ws.columns = [24, 12, 14, 14, 12, 16, 40].map((width) => ({ width }));
    ws.addRow([`${g.title} · ${monthLabel(month)}`]).font = { bold: true, size: 14 };
    ws.addRow([TXT.operator, TXT.day, TXT.project, TXT.category, TXT.amount, TXT.code, TXT.link]).font = { bold: true };
    for (const l of g.lines) {
      const r = ws.addRow([l.person?.full_name ?? '', dmy(l.spent_on), l.project?.code_name ?? '', TXT.cat[l.category] ?? l.category, l.amount_cents / 100, code(l.id), null]);
      r.getCell(5).numFmt = '#,##0.00 "€"';
      r.getCell(7).value = { text: TXT.link, hyperlink: link(l) };
    }
    const tot = ws.addRow([TXT.total, '', '', '', g.total / 100]);
    tot.getCell(5).numFmt = '#,##0.00 "€"';
    tot.font = { bold: true };
  }
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

// A4 orizzontale in punti; colori dei token (10)
const W = 841.89;
const H = 595.28;
const M = 36;
const INK = rgb(0.114, 0.114, 0.122);
const MUTED = rgb(0.431, 0.431, 0.451);

function safe(font: PDFFont, s: string): string {
  let out = '';
  for (const ch of s) {
    try {
      font.encodeText(ch);
      out += ch;
    } catch {
      out += '?';
    }
  }
  return out;
}

async function pdf(lines: Line[], month: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${TXT.title}, ${monthLabel(month)}`);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;
  const need = () => {
    if (y < M + 20) {
      page = doc.addPage([W, H]);
      y = H - M;
    }
  };
  const XS = [M, M + 190, M + 270, M + 360, M + 470, M + 560];
  const line = (cells: string[], f: PDFFont, size = 10, color = INK) => {
    need();
    cells.forEach((c, i) => page.drawText(safe(f, c), { x: XS[i]!, y, size, font: f, color }));
    y -= size + 7;
  };
  page.drawText(safe(bold, TXT.title), { x: M, y, size: 18, font: bold, color: INK });
  y -= 22;
  page.drawText(safe(font, `${TXT.month}: ${monthLabel(month)}`), { x: M, y, size: 11, font, color: MUTED });
  y -= 28;
  for (const g of groups(lines)) {
    need();
    page.drawText(safe(bold, g.title), { x: M, y, size: 13, font: bold, color: INK });
    y -= 20;
    line([TXT.operator, TXT.day, TXT.project, TXT.category, TXT.amount, TXT.code], bold, 9);
    if (!g.lines.length) line([TXT.none], font, 9, MUTED);
    for (const l of g.lines)
      line([l.person?.full_name ?? '', dmy(l.spent_on), l.project?.code_name ?? '', TXT.cat[l.category] ?? l.category, money(l.amount_cents), code(l.id)], font, 9);
    line([TXT.total, '', '', '', money(g.total)], bold, 10);
    y -= 14;
  }
  return await doc.save();
}

Deno.serve(
  handle(async (req, body) => {
    const db = serviceClient();
    await requireAdmin(req, db);
    const month = body.month;
    const format = body.format;
    if (typeof month !== 'string' || !/^\d{4}-\d{2}-01$/.test(month) || (format !== 'xlsx' && format !== 'pdf')) throw new AppError('VALIDATION');
    const { data, error } = await db
      .from('expenses')
      .select('id, report_id, category, amount_cents, spent_on, vip_advance, person:profiles!expenses_profile_id_fkey(full_name:legal_name), project:projects(code_name), report:expense_reports!inner(period_month)')
      .eq('status', 'approved')
      .eq('report.period_month', month);
    if (error) throw new Error(error.message);
    const lines = data as unknown as Line[];
    const admin = (Deno.env.get('NEXT_PUBLIC_ADMIN_URL') ?? 'http://localhost:3000').replace(/\/$/, '');
    // link alla nota nel pannello: chi lo apre deve entrare con il suo account (A-10)
    const link = (l: Line) => `${admin}/spese?month=${month.slice(0, 7)}&report=${l.report_id}`;
    const bytes = format === 'xlsx' ? await xlsx(lines, month, link) : await pdf(lines, month);
    const name = `note-spese-${month.slice(0, 7)}.${format}`;
    return new Response(new Blob([bytes as Uint8Array<ArrayBuffer>]), {
      status: 200,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-expose-headers': 'content-disposition',
        'content-type': format === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/pdf',
        'content-disposition': `attachment; filename="${name}"`,
      },
    });
  }),
);
