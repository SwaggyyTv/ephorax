// T-31b archivio delle note (R-78; 07 archive-expense-report, purge-receipts; D-29, D-68). TC-106 TC-107 TC-107b TC-108 TC-398 TC-439
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { PDFDocument } from 'npm:pdf-lib@1.17.1';
import { api, audits, callFn, errorCode, exec, FN_ENV, jwtFor, nowIso, serviceKey, sql, uid } from './_helpers.ts';

// JPEG minimo valido (1×1) con un marcatore per riconoscere i byte nel PDF
const JPEG = Uint8Array.from(atob(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==',
), (c) => c.charCodeAt(0));

async function upload(path: string) {
  const r = await fetch(`${api()}/storage/v1/object/receipts/${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${serviceKey()}`, 'content-type': 'image/jpeg', 'x-upsert': 'true' },
    body: JPEG,
  });
  assert(r.ok, await r.text());
}

/** Nota di Giulia di ottobre approvata con 2 righe e 2 foto. */
async function approvedReport(): Promise<string> {
  const g = uid('Giulia Bianchi');
  const rep = sql<{ id: string }>(`select id from expense_reports where profile_id = '${g}' and period_month = '2026-10-01'`)[0]!.id;
  for (const e of sql<{ id: string; receipt_path: string }>(`select id, receipt_path from expenses where report_id = '${rep}'`)) await upload(e.receipt_path);
  exec(`update expenses set status = 'approved' where report_id = '${rep}'`);
  exec(`update expense_reports set status = 'approved', decided_at = now(), archive_status = 'none', archive_path = null,
        archive_downloaded_at = null, archive_backed_up_at = null where id = '${rep}'`);
  return rep;
}

Deno.test('TC-398 [T-31b] archive-expense-report: senza segreto né JWT 401; operatore FORBIDDEN', async () => {
  const rep = await approvedReport();
  const r = await callFn('archive-expense-report', { report_id: rep });
  assertEquals(r.status, 401);
  await r.body?.cancel();
  assertEquals(await errorCode(await callFn('archive-expense-report', { report_id: rep }, { jwt: await jwtFor('Luca Testa') })), 'FORBIDDEN');
});

Deno.test('TC-398 [T-31b] archive-expense-report rifiuta una nota in bozza o purged', async () => {
  const luca = sql<{ id: string }>(`select id from expense_reports where profile_id = '${uid('Luca Testa')}' and period_month = '2026-11-01'`)[0]!.id;
  assertEquals(await errorCode(await callFn('archive-expense-report', { report_id: luca }, { secret: FN_ENV.PUSH_WEBHOOK_SECRET })), 'INVALID_STATE', 'nota in bozza');
  const rep = await approvedReport();
  exec(`update expense_reports set archive_status = 'purged' where id = '${rep}'`);
  assertEquals(await errorCode(await callFn('archive-expense-report', { report_id: rep }, { secret: FN_ENV.PUSH_WEBHOOK_SECRET })), 'INVALID_STATE', 'nota purged');
});

Deno.test('TC-106 [T-31b] archive-expense-report: PDF con riepilogo e una pagina per scontrino, JPEG non ricodificati', async () => {
  const rep = await approvedReport();
  const res = await callFn('archive-expense-report', { report_id: rep }, { secret: FN_ENV.PUSH_WEBHOOK_SECRET });
  assertEquals(res.status, 200, await res.clone().text());
  await res.body?.cancel();
  const row = sql<{ archive_status: string; archive_path: string }>(`select archive_status, archive_path from expense_reports where id = '${rep}'`)[0]!;
  assertEquals(row.archive_status, 'ready');
  assertEquals(row.archive_path, `2026-10/${uid('Giulia Bianchi')}.pdf`);
  const f = await fetch(`${api()}/storage/v1/object/archives/${row.archive_path}`, { headers: { authorization: `Bearer ${serviceKey()}` } });
  assert(f.ok);
  const bytes = new Uint8Array(await f.arrayBuffer());
  const pdf = await PDFDocument.load(bytes);
  assertEquals(pdf.getPageCount(), 3, 'riepilogo + 2 pagine scontrino');
  const hay = new TextDecoder('latin1').decode(bytes);
  assert(hay.includes(new TextDecoder('latin1').decode(JPEG)), 'i byte del JPEG sono nel PDF così come sono');
});

Deno.test('TC-398 [T-31b] Genera dal pannello (admin aal2) crea il PDF', async () => {
  const rep = await approvedReport();
  const res = await callFn('archive-expense-report', { report_id: rep }, { jwt: await jwtFor('Massimiliano', 'aal2') });
  assertEquals(res.status, 200);
  await res.body?.cancel();
  assertEquals(sql<{ s: string }>(`select archive_status s from expense_reports where id = '${rep}'`)[0]!.s, 'ready');
});

Deno.test('TC-107 [T-31b] purge-receipts senza PDF scaricato → INVALID_STATE', async () => {
  const rep = await approvedReport();
  exec(`update expense_reports set archive_status = 'ready', archive_path = '2026-10/x.pdf', archive_backed_up_at = now() where id = '${rep}'`);
  assertEquals(await errorCode(await callFn('purge-receipts', { month: '2026-10-01' }, { jwt: await jwtFor('Massimiliano', 'aal2') })), 'INVALID_STATE');
});

Deno.test('TC-107b [T-31b] purge-receipts senza backup su R2 → INVALID_STATE', async () => {
  const rep = await approvedReport();
  exec(`update expense_reports set archive_status = 'ready', archive_path = '2026-10/x.pdf', archive_downloaded_at = now() where id = '${rep}'`);
  assertEquals(await errorCode(await callFn('purge-receipts', { month: '2026-10-01' }, { jwt: await jwtFor('Massimiliano', 'aal2') })), 'INVALID_STATE');
});

Deno.test('TC-108 [T-31b] purge-receipts solo delle note approved, con il registro', async () => {
  const rep = await approvedReport();
  const gen = await callFn('archive-expense-report', { report_id: rep }, { secret: FN_ENV.PUSH_WEBHOOK_SECRET });
  assertEquals(gen.status, 200);
  await gen.body?.cancel();
  exec(`update expense_reports set archive_downloaded_at = now(), archive_backed_up_at = now() where id = '${rep}'`);
  const sara = sql<{ id: string }>(`select id from expense_reports where profile_id = '${uid('Sara Marini')}' and period_month = '2026-10-01'`)[0]!.id;
  exec(`update expense_reports set status = 'sent' where id = '${sara}'`);
  const saraFiles = sql<{ receipt_path: string }>(`select receipt_path from expenses where report_id = '${sara}'`);
  for (const f of saraFiles) await upload(f.receipt_path);
  const since = nowIso();
  const res = await callFn('purge-receipts', { month: '2026-10-01' }, { jwt: await jwtFor('Massimiliano', 'aal2') });
  assertEquals(res.status, 200);
  const out = (await res.json()) as { data?: { reports: number; files: number; freed_mb: number } } & { reports?: number; files?: number };
  const data = out.data ?? (out as { reports: number; files: number; freed_mb: number });
  assertEquals(data.reports, 1);
  assertEquals(data.files, 3, '2 foto + il PDF');
  assertEquals(sql<{ s: string }>(`select archive_status s from expense_reports where id = '${rep}'`)[0]!.s, 'purged');
  assertEquals(sql(`select 1 from storage.objects where bucket_id = 'receipts' and name in (select receipt_path from expenses where report_id = '${rep}')`).length, 0);
  assertEquals(sql(`select 1 from storage.objects where bucket_id = 'receipts' and name in (select receipt_path from expenses where report_id = '${sara}')`).length, saraFiles.length,
    'foto della nota non approvata intatte');
  assertEquals(audits('expense.archive_purged', since).length, 1);
});

Deno.test('TC-439 [T-31b] D-68: PDF dell\'invio a parte; il PDF finale lo sostituisce', async () => {
  const g = uid('Giulia Bianchi');
  const rep = sql<{ id: string }>(`select id from expense_reports where profile_id = '${g}' and period_month = '2026-10-01'`)[0]!.id;
  for (const e of sql<{ receipt_path: string }>(`select receipt_path from expenses where report_id = '${rep}'`)) await upload(e.receipt_path);
  exec(`update expenses set status = 'sent' where report_id = '${rep}'`);
  exec(`update expense_reports set status = 'sent', archive_status = 'none', archive_path = null, sent_pdf_path = null where id = '${rep}'`);
  const res = await callFn('archive-expense-report', { report_id: rep }, { secret: FN_ENV.PUSH_WEBHOOK_SECRET });
  assertEquals(res.status, 200, await res.clone().text());
  await res.body?.cancel();
  const sent = sql<{ sent_pdf_path: string; archive_status: string }>(`select sent_pdf_path, archive_status from expense_reports where id = '${rep}'`)[0]!;
  assertEquals(sent.sent_pdf_path, `2026-10/${g}-inviata.pdf`);
  assertEquals(sent.archive_status, 'none', 'la nota inviata non è ancora archiviata');
  const f = await fetch(`${api()}/storage/v1/object/archives/${sent.sent_pdf_path}`, { headers: { authorization: `Bearer ${serviceKey()}` } });
  assert(f.ok);
  assertEquals((await PDFDocument.load(new Uint8Array(await f.arrayBuffer()))).getPageCount(), 3, 'riepilogo + 2 pagine scontrino');
  // chiuse le approvazioni: PDF finale e niente più PDF dell'invio
  exec(`update expenses set status = 'approved' where report_id = '${rep}'`);
  exec(`update expense_reports set status = 'approved', decided_at = now() where id = '${rep}'`);
  const fin = await callFn('archive-expense-report', { report_id: rep }, { secret: FN_ENV.PUSH_WEBHOOK_SECRET });
  assertEquals(fin.status, 200, await fin.clone().text());
  await fin.body?.cancel();
  const row = sql<{ sent_pdf_path: string | null; archive_path: string }>(`select sent_pdf_path, archive_path from expense_reports where id = '${rep}'`)[0]!;
  assertEquals(row.sent_pdf_path, null);
  assertEquals(row.archive_path, `2026-10/${g}.pdf`);
  const gone = await fetch(`${api()}/storage/v1/object/archives/${sent.sent_pdf_path}`, { headers: { authorization: `Bearer ${serviceKey()}` } });
  assertEquals(gone.status === 400 || gone.status === 404, true, 'il PDF dell\'invio è stato cancellato');
  await gone.body?.cancel();
});
