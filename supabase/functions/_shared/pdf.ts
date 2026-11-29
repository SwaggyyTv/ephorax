// PDF della nota spese (R-78; T-08 punto 3, TC-276) con pdf-lib: una pagina di riepilogo e una per scontrino.
// I JPEG si incorporano così come sono salvati (embedJpg copia i byte, nessuna ricodifica): niente elaborazione di
// immagini nelle Edge Functions (02 Limiti dei piani gratuiti).
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'npm:pdf-lib@1.17.1';

export interface ReceiptPage {
  jpeg: Uint8Array;
  caption: string; // categoria, importo, data, codice scontrino
}

export interface ReportSummary {
  title: string; // "Nota spese di {nome}, {mese}"
  rows: { day: string; category: string; amount: string; vip: boolean; status: string }[];
  totals: { reimburse: string; invoice: string };
}

// A4 in punti
const W = 595.28;
const H = 841.89;
const M = 40;
const INK = rgb(0.114, 0.114, 0.122); // ink #1D1D1F (10)
const MUTED = rgb(0.431, 0.431, 0.451); // muted #6E6E73 (10)

/** Il font standard Helvetica (WinAnsi) non ha tutti i caratteri: quelli fuori codifica diventano "?". */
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

function summaryPages(doc: PDFDocument, font: PDFFont, bold: PDFFont, s: ReportSummary) {
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;
  const line = (cells: string[], f: PDFFont, size: number, color = INK) => {
    const xs = [M, M + 70, M + 230, M + 330, M + 380];
    cells.forEach((c, i) => page.drawText(safe(f, c), { x: xs[i]!, y, size, font: f, color }));
    y -= size + 8;
  };
  page.drawText(safe(bold, s.title), { x: M, y, size: 18, font: bold, color: INK });
  y -= 34;
  for (const r of s.rows) {
    if (y < M + 60) {
      page = doc.addPage([W, H]);
      y = H - M;
    }
    line([r.day, r.category, r.amount, r.vip ? 'VIP' : '', r.status], font, 10);
  }
  y -= 12;
  line([`Da rimborsare: ${s.totals.reimburse}`], bold, 12);
  line([`Da fatturare: ${s.totals.invoice}`], bold, 12);
}

/** Una pagina di riepilogo e una pagina per scontrino. */
export async function buildReportPdf(summary: ReportSummary, pages: ReceiptPage[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  summaryPages(doc, font, bold, summary);
  for (const p of pages) {
    const img = await doc.embedJpg(p.jpeg);
    const page = doc.addPage([W, H]);
    const maxW = W - 2 * M;
    const maxH = H - 2 * M - 30;
    const k = Math.min(maxW / img.width, maxH / img.height, 1);
    const w = img.width * k;
    const h = img.height * k;
    page.drawImage(img, { x: (W - w) / 2, y: H - M - h, width: w, height: h });
    page.drawText(safe(font, p.caption), { x: M, y: M, size: 10, font, color: MUTED });
  }
  // useObjectStreams: false lascia ogni immagine in uno stream a sé, con i byte del JPEG intatti
  return await doc.save({ useObjectStreams: false });
}
