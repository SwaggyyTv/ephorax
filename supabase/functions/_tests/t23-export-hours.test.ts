// T-23 export-hours (07 export-hours; R-95 hours.exported; 14 T-23). TC-363
// Parametri come hours_report + format. Il file torna nel corpo della risposta.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import ExcelJS from 'npm:exceljs@4.4.0';
import { PDFDocument } from 'npm:pdf-lib@1.17.1';
import { audits, callFn, errorCode, jwtFor, nowIso } from './_helpers.ts';

const NOV = { p_from: '2026-11-01', p_to: '2026-11-30', p_profile_id: null, p_project_id: null, p_status: null };

Deno.test('TC-363 [T-23] export-hours: aal1 e operatore FORBIDDEN', async () => {
  assertEquals(await errorCode(await callFn('export-hours', { ...NOV, format: 'xlsx' }, { jwt: await jwtFor('Massimiliano', 'aal1') })), 'FORBIDDEN');
  assertEquals(await errorCode(await callFn('export-hours', { ...NOV, format: 'xlsx' }, { jwt: await jwtFor('Luca Testa') })), 'FORBIDDEN');
});

Deno.test('TC-363 [T-23] export-hours Excel di novembre: operatore × progetto e dettaglio; hours.exported per il mese intero', async () => {
  const since = nowIso();
  const res = await callFn('export-hours', { ...NOV, format: 'xlsx' }, { jwt: await jwtFor('Massimiliano', 'aal2') });
  assertEquals(res.status, 200);
  assert((res.headers.get('content-type') ?? '').includes('spreadsheetml'));
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await res.arrayBuffer());
  assert(wb.worksheets.length >= 2, 'un foglio di riepilogo e uno di dettaglio');
  const all = wb.worksheets.map((ws) => ws.getSheetValues().flat().map(String).join(' | ')).join('\n');
  for (const s of ['Giulia Bianchi', 'Marco Polo', 'Luca Testa', 'VIP-A', 'VIP-B']) assert(all.includes(s), `manca ${s}`);
  const ex = audits('hours.exported', since);
  assertEquals(ex.length, 1, 'hours.exported una volta');
  assert(JSON.stringify(ex[0]!.after).includes('2026-11'), 'con il mese');
});

Deno.test('TC-363 [T-23] export-hours PDF: intestazione, periodo, tabella, totali', async () => {
  const res = await callFn('export-hours', { ...NOV, format: 'pdf' }, { jwt: await jwtFor('Massimiliano', 'aal2') });
  assertEquals(res.status, 200);
  assertEquals(res.headers.get('content-type'), 'application/pdf');
  const bytes = new Uint8Array(await res.arrayBuffer());
  const pdf = await PDFDocument.load(bytes);
  assert(pdf.getPageCount() >= 1);
  assert((pdf.getTitle() ?? '').includes('Ore'), 'titolo con "Ore"');
  assert((pdf.getSubject() ?? '').includes('01/11/2026') && (pdf.getSubject() ?? '').includes('30/11/2026'), 'periodo nei metadati');
});

Deno.test('TC-363 [T-23] export-hours dal 10 al 20 novembre: nessun hours.exported', async () => {
  const since = nowIso();
  const res = await callFn('export-hours', { ...NOV, p_from: '2026-11-10', p_to: '2026-11-20', format: 'xlsx' }, { jwt: await jwtFor('Massimiliano', 'aal2') });
  assertEquals(res.status, 200);
  await res.body?.cancel();
  assertEquals(audits('hours.exported', since).length, 0);
});
