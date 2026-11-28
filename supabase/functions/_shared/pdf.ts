// T-08 punto 3 e R-78: PDF della nota con pdf-lib, JPEG incorporati così come sono (nessuna ricodifica). Stub della Parte B.
export interface ReceiptPage {
  jpeg: Uint8Array;
  caption: string; // categoria, importo, data, codice scontrino
}

export interface ReportSummary {
  title: string; // "Nota spese di {nome}, {mese}"
  rows: { day: string; category: string; amount: string; vip: boolean; status: string }[];
  totals: { reimburse: string; invoice: string };
}

/** Una pagina di riepilogo e una pagina per scontrino. */
export function buildReportPdf(_summary: ReportSummary, _pages: ReceiptPage[]): Promise<Uint8Array> {
  throw new Error('non implementato: buildReportPdf');
}
