// T-31 export-expenses (07 export-expenses; R-76; D-04). TC-394
// Seed: note di ottobre di Sara e Giulia inviate; il test le approva prima dell'export.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import ExcelJS from 'npm:exceljs@4.4.0';
import { PDFDocument } from 'npm:pdf-lib@1.17.1';
import { callFn, errorCode, exec, FN_ENV, jwtFor } from './_helpers.ts';

const OCT = { month: '2026-10-01' };

function approveOctober() {
  exec(`update expenses set status = 'approved' where report_id in (select id from expense_reports where period_month = '2026-10-01')
        and category <> 'taxi'`);
  exec(`update expenses set status = 'rejected' where report_id in (select id from expense_reports where period_month = '2026-10-01') and category = 'taxi'`);
  exec(`update expense_reports set status = 'approved', decided_at = now() where period_month = '2026-10-01'`);
}

Deno.test('TC-394 [T-31] export-expenses: operatore FORBIDDEN', async () => {
  assertEquals(await errorCode(await callFn('export-expenses', { ...OCT, format: 'xlsx' }, { jwt: await jwtFor('Luca Testa') })), 'FORBIDDEN');
});

Deno.test('TC-394 [T-31] export-expenses Excel: "Da rimborsare" e "Da fatturare al VIP", solo approvate, codice e link, nessun URL firmato', async () => {
  approveOctober();
  const res = await callFn('export-expenses', { ...OCT, format: 'xlsx' }, { jwt: await jwtFor('Massimiliano', 'aal2') });
  assertEquals(res.status, 200);
  const buf = await res.arrayBuffer();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const text = wb.worksheets.map((ws) => ws.getSheetValues().flat().map((v) => (typeof v === 'object' && v && 'hyperlink' in v ? String((v as { hyperlink: string }).hyperlink) : String(v))).join(' | ')).join('\n');
  assert(text.includes('Da rimborsare'));
  assert(text.includes('Da fatturare al VIP'));
  assert(!/Taxi/i.test(text), 'righe rifiutate escluse');
  assert(text.includes(FN_ENV.NEXT_PUBLIC_ADMIN_URL ?? 'http://localhost:3000'), 'link alla nota nel pannello');
  assert(!/token=|X-Amz-Signature|\/object\/sign\//.test(text), 'nessun URL firmato');
  assert(!new TextDecoder().decode(new Uint8Array(buf)).includes('/object/sign/'), 'nessun URL firmato nel file');
});

Deno.test('TC-394 [T-31] export-expenses PDF', async () => {
  const res = await callFn('export-expenses', { ...OCT, format: 'pdf' }, { jwt: await jwtFor('Massimiliano', 'aal2') });
  assertEquals(res.status, 200);
  assertEquals(res.headers.get('content-type'), 'application/pdf');
  const pdf = await PDFDocument.load(new Uint8Array(await res.arrayBuffer()));
  assert(pdf.getPageCount() >= 1);
});
