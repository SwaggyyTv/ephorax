// T-08 punto 3: PDF di 30 scontrini da 1600 px con pdf-lib nei limiti di Supabase Free (02 Limiti: 2 s di CPU). TC-276
// Prova locale del modulo _shared/pdf.ts: misura CPU e memoria e controlla che i JPEG siano incorporati così come sono.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import jpeg from 'npm:jpeg-js@0.4.4';
import { PDFDocument } from 'npm:pdf-lib@1.17.1';
import { buildReportPdf } from '../_shared/pdf.ts';

function receipt(seed: number): Uint8Array {
  const width = 1600;
  const height = 1200;
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    const p = i / 4;
    data[i] = (p * 7 + seed * 31) % 256;
    data[i + 1] = ((p / width) * 3 + seed) % 256;
    data[i + 2] = (p % width) % 256;
    data[i + 3] = 255;
  }
  return new Uint8Array(jpeg.encode({ data, width, height }, 70).data);
}

const indexOf = (hay: Uint8Array, needle: Uint8Array) => {
  outer: for (let i = 0; i <= hay.length - needle.length; i++) {
    for (let j = 0; j < 64; j++) if (hay[i + j] !== needle[j]) continue outer;
    for (let j = 64; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
};

Deno.test('TC-276 [T-08] 30 JPEG da 1600 px qualità 0.7: PDF in meno di 1 s di CPU, JPEG con gli stessi byte', async () => {
  const pages = Array.from({ length: 30 }, (_, i) => ({ jpeg: receipt(i), caption: `Pasti · 12,50 € · 2${i % 10}/10/2026 · R-${i}` }));
  const summary = {
    title: 'Nota spese di Giulia Bianchi, ottobre 2026',
    rows: pages.map((_, i) => ({ day: `${(i % 28) + 1}/10`, category: 'Pasti', amount: '12,50 €', vip: i % 3 === 0, status: 'Approvata' })),
    totals: { reimburse: '250,00 €', invoice: '125,00 €' },
  };
  const mem0 = Deno.memoryUsage().rss;
  const cpu0 = performance.now();
  const pdf = await buildReportPdf(summary, pages);
  const ms = performance.now() - cpu0;
  const mem = Deno.memoryUsage().rss - mem0;
  console.log(`TC-276: ${ms.toFixed(0)} ms, memoria +${(mem / 1048576).toFixed(1)} MB, PDF ${(pdf.length / 1048576).toFixed(2)} MB`);
  assert(ms < 1000, `generazione in ${ms.toFixed(0)} ms`);
  assert(mem < 200 * 1048576, 'sotto i 256 MB della funzione');
  const doc = await PDFDocument.load(pdf);
  assertEquals(doc.getPageCount(), 31);
  for (const p of [pages[0]!, pages[14]!, pages[29]!]) assert(indexOf(pdf, p.jpeg) >= 0, 'JPEG incorporato senza ricodifica');
});
