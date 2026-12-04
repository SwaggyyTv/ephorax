// T-30 note spese dal telefono (08 M-13, M-14, M-15; R-70…R-74; 12). TC-66 TC-67 TC-388 TC-389 TC-390
import { expect, test, type Page } from '@playwright/test';
import { closeS3, exec, goTab, openApp, receiptJpeg, resetDb, setNow, SEED_NOW, sql, t, TID, uid } from './_pwa';

test.beforeEach(() => resetDb());

async function newExpense(page: Page) {
  await page.getByRole('button', { name: t('Aggiungi spesa') }).click();
  return page.getByRole('dialog', { name: t('Nuova spesa') });
}
const addBtn = (d: ReturnType<Page['getByRole']>) => d.getByRole('button', { name: t('Aggiungi alla nota di novembre') });

test('TC-66 [T-30] Nuova spesa senza foto disabilitata; con foto → riga', async ({ page }) => {
  await setNow(SEED_NOW, page);
  await openApp(page, 'Luca Testa');
  await goTab(page, 'Spese');
  const d = await newExpense(page);
  await d.getByPlaceholder('0,00 €').fill('12,00');
  await d.getByRole('button', { name: t('Parcheggio') }).click();
  await expect(addBtn(d)).toBeDisabled();
  await expect(d.getByText(t('Disponibile dopo la foto dello scontrino'))).toBeVisible();
  await d.getByTestId(TID.receiptInput).setInputFiles(await receiptJpeg(page));
  await expect(d.getByRole('button', { name: t('Rifai') })).toBeVisible();
  await addBtn(d).click();
  await expect(d).toHaveCount(0);
  await expect(page.getByRole('listitem').filter({ hasText: t('Parcheggio') }).filter({ hasText: '12,00' })).toHaveCount(2); // quella del seed + la nuova
  expect(sql(`select 1 from expenses where profile_id = '${uid('Luca Testa')}' and amount_cents = 1200`)).toHaveLength(2);
});

test('TC-67 [T-30] prima del 30: "Potrai inviarla dal 30 novembre"; il 30 si invia', async ({ page }) => {
  await setNow(SEED_NOW, page);
  await openApp(page, 'Luca Testa');
  await goTab(page, 'Spese');
  const send = page.getByRole('button', { name: t('Invia nota spese di novembre') });
  await expect(send).toBeDisabled();
  await expect(page.getByText(t('Potrai inviarla dal 30 novembre'))).toBeVisible();
  await setNow('2026-11-30 18:00', page);
  await page.reload();
  await goTab(page, 'Spese');
  await send.click();
  const d = page.getByRole('dialog');
  await expect(d).toContainText(t("Dopo l'invio non potrai più modificare le righe, a meno che la nota venga rifiutata."));
  await d.getByRole('button', { name: t('Invia al coordinatore') }).click();
  await expect(page.getByText(/Inviata .+\. Ora le righe non si modificano: aspetta la risposta\./)).toBeVisible();
});

test('TC-388 [T-30] M-13: Luca con promemoria, Giulia con ottobre inviata, Sara senza spese di novembre', async ({ page, browser }) => {
  await setNow(SEED_NOW, page);
  await openApp(page, 'Luca Testa');
  await goTab(page, 'Spese');
  await expect(page.getByRole('heading', { name: t('Nota spese di novembre') })).toBeVisible();
  await expect(page.getByTestId(TID.reportTotal)).toContainText('12,00 €');
  await expect(page.getByTestId(TID.reportTotal)).toContainText(t('In compilazione'));
  // D-68 S1: il promemoria compare solo quando la nota si può inviare (R-74)
  await expect(page.getByTestId(TID.expensePending)).toHaveCount(0);
  // selettore mese: ottobre in sola lettura
  await page.getByRole('button', { name: /‹ ottobre/ }).click();
  await expect(page.getByRole('button', { name: t('Aggiungi spesa') })).toHaveCount(0);
  for (const [name, check] of [
    ['Giulia Bianchi', /Inviata .+\. Ora le righe non si modificano: aspetta la risposta\./],
    ['Sara Marini', t('Ancora nessuna spesa.')],
  ] as const) {
    const ctx = await browser.newContext({ ...test.info().project.use });
    const p = await ctx.newPage();
    await setNow(SEED_NOW, p);
    await openApp(p, name, { mfa: name === 'Sara Marini' });
    if (name === 'Sara Marini') {
      await goTab(p, 'Altro');
      await p.getByRole('button', { name: t('La mia nota spese') }).or(p.getByRole('link', { name: t('La mia nota spese') })).first().click();
    } else {
      // Giulia è TL del turno corrente: la nota è in Altro → La mia nota spese; si guarda ottobre
      await goTab(p, 'Altro');
      await p.getByRole('button', { name: t('La mia nota spese') }).or(p.getByRole('link', { name: t('La mia nota spese') })).first().click();
      await p.getByRole('button', { name: /‹ ottobre/ }).click();
    }
    await expect(p.getByText(check)).toBeVisible();
    await ctx.close();
  }
  // l'1 dicembre la nota di novembre è ancora in bozza: promemoria con Invia ora (D-68 S1)
  await setNow('2026-12-01 09:00', page);
  await page.reload();
  await goTab(page, 'Spese');
  const pending = page.getByTestId(TID.expensePending);
  await expect(pending).toContainText(t('Hai {n} spese di {mese} da inviare', { n: 1, mese: 'novembre' }));
  await pending.getByRole('button', { name: t('Invia ora') }).click();
  await expect(page.getByRole('dialog')).toContainText(t("Dopo l'invio non potrai più modificare le righe, a meno che la nota venga rifiutata."));
});

test('TC-389 [T-30] M-14 progetto: Marco turno attivo; Luca senza turno attivo; Sara senza turni recenti', async ({ page, browser }) => {
  await setNow(SEED_NOW, page);
  await openApp(page, 'Marco Polo');
  await goTab(page, 'Spese');
  let d = await newExpense(page);
  await expect(d.getByText(t('{progetto} · turno in corso, collegato in automatico', { progetto: 'VIP-A' }))).toBeVisible();
  // Luca a turno chiuso: select con i progetti degli ultimi 31 giorni
  await closeS3();
  const ctx = await browser.newContext({ ...test.info().project.use });
  const p = await ctx.newPage();
  await setNow('2026-11-26 20:00', p);
  await openApp(p, 'Luca Testa');
  await goTab(p, 'Spese');
  d = await newExpense(p);
  const opts = await d.getByLabel(t('Progetto')).locator('option').allTextContents();
  expect(opts.join('|')).toContain('VIP-A');
  expect(opts.join('|')).toContain('VIP-B');
  expect(opts.join('|')).not.toContain('Training K9');
  await ctx.close();
  // Sara: nessun turno negli ultimi 31 giorni
  exec(`update shifts set starts_at = starts_at + interval '60 days', ends_at = ends_at + interval '60 days' where id in (select shift_id from shift_assignments where profile_id = '${uid('Sara Marini')}')`);
  const c2 = await browser.newContext({ ...test.info().project.use });
  const q = await c2.newPage();
  await setNow(SEED_NOW, q);
  await openApp(q, 'Sara Marini', { mfa: true });
  await goTab(q, 'Altro');
  await q.getByRole('button', { name: t('La mia nota spese') }).or(q.getByRole('link', { name: t('La mia nota spese') })).first().click();
  d = await newExpense(q);
  await expect(d.getByText(t('Nessun progetto recente: chiedi al coordinatore'))).toBeVisible();
  await c2.close();
});

test('TC-390 [T-30] spesa offline con foto il 30/11 alle 23:50, rete l\'1/12: file caricato, spesa nella nota di novembre', async ({ page, context }) => {
  await closeS3();
  await setNow('2026-11-30 23:50', page);
  await openApp(page, 'Luca Testa');
  await goTab(page, 'Spese');
  // attesa: i progetti recenti arrivano prima di togliere la rete (si caricano all'apertura della scheda)
  await page.waitForLoadState('networkidle');
  const d = await newExpense(page);
  // attesa: il progetto VIP-A è fra le opzioni prima di togliere la rete
  await expect(d.getByLabel(t('Progetto')).locator('option', { hasText: 'VIP-A' })).toHaveCount(1);
  await context.setOffline(true);
  await d.getByPlaceholder('0,00 €').fill('8,50');
  await d.getByLabel(t('Progetto')).selectOption({ label: 'VIP-A' });
  await d.getByRole('button', { name: t('Pasti') }).click();
  await d.getByTestId(TID.receiptInput).setInputFiles(await receiptJpeg(page));
  await addBtn(d).click();
  await setNow('2026-12-01 00:10', page);
  await context.setOffline(false);
  await expect
    .poll(() => sql<{ m: string; p: string }>(`select r.period_month::text m, e.receipt_path p from expenses e join expense_reports r on r.id = e.report_id where e.profile_id = '${uid('Luca Testa')}' and e.amount_cents = 850`), { timeout: 45_000 }) // attesa: controllo dei 30 s della coda (12, regola 3) più l'invio
    .toEqual([expect.objectContaining({ m: '2026-11-01' })]);
  const path = sql<{ p: string }>(`select receipt_path p from expenses where profile_id = '${uid('Luca Testa')}' and amount_cents = 850`)[0]!.p;
  expect(sql(`select 1 from storage.objects where bucket_id = 'receipts' and name = '${path}'`)).toHaveLength(1);
});
