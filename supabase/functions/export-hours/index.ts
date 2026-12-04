// export-hours (07; 09 A-11 Report; R-95). T-23, TC-88, TC-363.
// Excel (exceljs) o PDF (pdf-lib) delle ore: riepilogo operatore × progetto e dettaglio timbrature. Parametri come
// hours_report + format. I dati arrivano da hours_report chiamata con il JWT di chi esporta (stessi permessi e
// stessi minuti di fn_work_minutes, R-02). Per ogni mese intero compreso nel periodo scrive `hours.exported` (R-95).
// I testi del file sono qui come quelli del PDF della nota spese (_shared/pdf.ts): le funzioni non leggono it.json (D-57).
import ExcelJS from 'npm:exceljs@4.4.0';
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'npm:pdf-lib@1.17.1';
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import { AppError, audit, handle, requireAdmin, serviceClient } from '../_shared/admin.ts';

interface Row {
  time_entry_id: string | null;
  profile: string;
  project: string;
  day: string;
  planned_start: string;
  planned_end: string;
  clock_in: string | null;
  clock_out: string | null;
  worked_min: number;
  flags: string[];
}

const TXT = {
  title: 'Ore per operatore e progetto',
  period: 'Periodo',
  summary: 'Riepilogo',
  detail: 'Dettaglio',
  operator: 'Operatore',
  project: 'Progetto',
  hours: 'Ore',
  minutes: 'Minuti',
  day: 'Giorno',
  planned: 'Previsto',
  in: 'Entrata',
  out: 'Uscita',
  status: 'Stato',
  total: 'Totale',
  projectTotal: 'Totale progetto',
  flag: {
    open: 'In corso',
    end_requested: 'Fine richiesta',
    out_of_zone: 'Fuori zona',
    corrected: 'Corretta',
    closed_by_tl: 'Chiusa dal TL',
    clock_skew: 'Orario telefono anomalo',
    never_opened: 'Servizio mai aperto',
  } as Record<string, string>,
};

const ROME = 'Europe/Rome';
const hm = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('it-IT', { timeZone: ROME, hour: '2-digit', minute: '2-digit' }) : '—';
const dmy = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
const dur = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Mesi interi compresi in [from, to] ("2026-11"). */
export function fullMonths(from: string, to: string): string[] {
  const out: string[] = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  if (from.slice(8) !== '01') m += 1;
  for (;;) {
    if (m > 12) {
      y += 1;
      m = 1;
    }
    const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    if (last > to) break;
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
  }
  return out;
}

/** Riepilogo operatore × progetto (solo righe con timbratura). */
function summarize(rows: Row[]) {
  const map = new Map<string, { profile: string; project: string; min: number }>();
  for (const r of rows) {
    if (!r.time_entry_id) continue;
    const k = `${r.profile}|${r.project}`;
    const cur = map.get(k) ?? { profile: r.profile, project: r.project, min: 0 };
    cur.min += r.worked_min;
    map.set(k, cur);
  }
  const list = [...map.values()].sort(
    (a, b) => a.profile.localeCompare(b.profile) || a.project.localeCompare(b.project),
  );
  const projects = new Map<string, number>();
  for (const x of list) projects.set(x.project, (projects.get(x.project) ?? 0) + x.min);
  return {
    list,
    projects: [...projects.entries()].sort((a, b) => a[0].localeCompare(b[0])),
    total: list.reduce((s, x) => s + x.min, 0),
  };
}

async function xlsx(rows: Row[], from: string, to: string): Promise<Uint8Array> {
  const s = summarize(rows);
  const wb = new ExcelJS.Workbook();
  wb.title = `${TXT.title} ${dmy(from)} - ${dmy(to)}`;
  const a = wb.addWorksheet(TXT.summary);
  a.columns = [
    { header: TXT.operator, width: 26 },
    { header: TXT.project, width: 16 },
    { header: TXT.hours, width: 10 },
    { header: TXT.minutes, width: 10 },
  ];
  for (const x of s.list) a.addRow([x.profile, x.project, dur(x.min), x.min]);
  for (const [p, min] of s.projects) a.addRow([TXT.projectTotal, p, dur(min), min]);
  a.addRow([TXT.total, '', dur(s.total), s.total]);
  a.getRow(1).font = { bold: true };
  const d = wb.addWorksheet(TXT.detail);
  d.columns = [
    { header: TXT.operator, width: 26 },
    { header: TXT.project, width: 14 },
    { header: TXT.day, width: 12 },
    { header: TXT.planned, width: 14 },
    { header: TXT.in, width: 9 },
    { header: TXT.out, width: 9 },
    { header: TXT.hours, width: 9 },
    { header: TXT.status, width: 30 },
  ];
  for (const r of rows)
    d.addRow([
      r.profile,
      r.project,
      dmy(r.day),
      `${hm(r.planned_start)}–${hm(r.planned_end)}`,
      hm(r.clock_in),
      r.clock_in ? hm(r.clock_out) : '—',
      r.time_entry_id ? dur(r.worked_min) : '—',
      r.flags.map((f) => TXT.flag[f] ?? f).join(', '),
    ]);
  d.getRow(1).font = { bold: true };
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
  for (const ch of s.replace('–', '-').replace('—', '-')) {
    try {
      font.encodeText(ch);
      out += ch;
    } catch {
      out += '?';
    }
  }
  return out;
}

async function pdf(rows: Row[], from: string, to: string): Promise<Uint8Array> {
  const s = summarize(rows);
  const doc = await PDFDocument.create();
  const period = `${dmy(from)} - ${dmy(to)}`;
  doc.setTitle(`${TXT.title}, ${period}`);
  doc.setSubject(`${TXT.period}: ${period}`);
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
  const line = (cells: string[], xs: number[], f: PDFFont, size = 10, color = INK) => {
    need();
    cells.forEach((c, i) => page.drawText(safe(f, c), { x: xs[i]!, y, size, font: f, color }));
    y -= size + 7;
  };
  page.drawText(safe(bold, TXT.title), { x: M, y, size: 18, font: bold, color: INK });
  y -= 22;
  page.drawText(safe(font, `${TXT.period}: ${period}`), { x: M, y, size: 11, font, color: MUTED });
  y -= 28;
  const XS = [M, M + 220, M + 340];
  line([TXT.operator, TXT.project, TXT.hours], XS, bold);
  for (const x of s.list) line([x.profile, x.project, dur(x.min)], XS, font);
  y -= 6;
  for (const [p, min] of s.projects) line([TXT.projectTotal, p, dur(min)], XS, bold);
  line([TXT.total, '', dur(s.total)], XS, bold, 11);
  y -= 18;
  need();
  page.drawText(safe(bold, TXT.detail), { x: M, y, size: 13, font: bold, color: INK });
  y -= 20;
  const XD = [M, M + 170, M + 250, M + 320, M + 410, M + 460, M + 510, M + 560];
  line([TXT.operator, TXT.project, TXT.day, TXT.planned, TXT.in, TXT.out, TXT.hours, TXT.status], XD, bold, 9);
  for (const r of rows)
    line(
      [
        r.profile,
        r.project,
        dmy(r.day),
        `${hm(r.planned_start)}-${hm(r.planned_end)}`,
        hm(r.clock_in),
        r.clock_in ? hm(r.clock_out) : '-',
        r.time_entry_id ? dur(r.worked_min) : '-',
        r.flags.map((f) => TXT.flag[f] ?? f).join(', '),
      ],
      XD,
      font,
      9,
    );
  return await doc.save();
}

Deno.serve(
  handle(async (req, body) => {
    const db = serviceClient();
    const actor = await requireAdmin(req, db);
    const from = body.p_from;
    const to = body.p_to;
    const format = body.format;
    if (!isDay(from) || !isDay(to) || from > to || (format !== 'xlsx' && format !== 'pdf'))
      throw new AppError('VALIDATION');
    // hours_report con il JWT di chi chiama: is_admin() e aal2 li controlla anche il database
    const user = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { authorization: req.headers.get('authorization') ?? '' } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await user.rpc('hours_report', {
      p_from: from,
      p_to: to,
      p_profile_id: body.p_profile_id ?? null,
      p_project_id: body.p_project_id ?? null,
      p_status: body.p_status ?? null,
    });
    if (error) throw new AppError(error.message === 'FORBIDDEN' ? 'FORBIDDEN' : 'VALIDATION');
    const rows = (data as { data: { rows: (Row & { profile_id: string })[] } }).data.rows;
    // D-64.2 N2: nei documenti esterni il nome completo, non quello mostrato nell'app
    const ids = [...new Set(rows.map((r) => r.profile_id))];
    if (ids.length) {
      const { data: people } = await db.from('profiles').select('id, legal_name').in('id', ids);
      const legal = new Map(((people ?? []) as { id: string; legal_name: string }[]).map((p) => [p.id, p.legal_name]));
      for (const r of rows) r.profile = legal.get(r.profile_id) ?? r.profile;
    }
    const bytes = format === 'xlsx' ? await xlsx(rows, from, to) : await pdf(rows, from, to);
    // R-95: un mese intero esportato (senza filtri) resta nel registro, così la conservazione sa che è stato esportato
    if (!body.p_profile_id && !body.p_project_id && !body.p_status)
      for (const month of fullMonths(from, to))
        await audit(db, {
          actor_id: actor,
          action: 'hours.exported',
          entity: 'month_closures',
          entity_id: month,
          after: { month, format },
        });
    const name = `ore-${from}-${to}.${format}`;
    return new Response(new Blob([bytes as Uint8Array<ArrayBuffer>]), {
      status: 200,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-expose-headers': 'content-disposition',
        'content-type':
          format === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/pdf',
        'content-disposition': `attachment; filename="${name}"`,
      },
    });
  }),
);
