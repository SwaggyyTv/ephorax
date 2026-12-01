// TC-351 [T-20] M-19 Chiedi ferie e M-25 Approva (08 M-19, M-25; R-50…R-52; D-16).
import { expect, test } from '@playwright/test';
import { exec, goTab, openApp, resetDb, setNow, SEED_NOW, sql, t, uid } from './_pwa';

test.beforeEach(async ({ page }) => {
  resetDb();
  await setNow(SEED_NOW, page);
});

async function openLeave(page: import('@playwright/test').Page) {
  await goTab(page, 'Altro');
  await page.getByRole('button', { name: t('Chiedi ferie') }).or(page.getByRole('link', { name: t('Chiedi ferie') })).first().click();
}

test('TC-351 [T-20] Luca chiede ferie, annulla una richiesta in attesa', async ({ page }) => {
  await openApp(page, 'Luca Testa');
  await openLeave(page);
  await expect(page.getByText(t('La richiesta va al coordinatore. Non ci sono saldi da gestire.'))).toBeVisible();
  await page.getByLabel(t('Dal'), { exact: true }).fill('2026-12-21');
  await page.getByLabel(t('Al'), { exact: true }).fill('2026-12-22');
  await page.getByLabel(t('Nota')).fill('Natale');
  await page.getByRole('button', { name: t('Invia richiesta') }).click();
  const item = page.getByRole('listitem').filter({ hasText: 'Natale' });
  await expect(item).toContainText(t('In attesa'));
  await item.getByRole('button', { name: t('Annulla') }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Natale' })).toHaveCount(0);
  expect(sql(`select 1 from leave_requests where note = 'Natale' and status = 'pending'`)).toHaveLength(0);
});

test('TC-351 [T-20] approvate: "Per annullarle chiedi al coordinatore."; annullate da un admin: chip e motivo', async ({ page }) => {
  const l = uid('Luca Testa');
  exec(`update leave_requests set status = 'approved', decided_by = '${uid('Massimiliano')}', decided_at = now() where profile_id = '${l}'`);
  exec(`insert into leave_requests (profile_id, start_date, end_date, note, status, cancelled_by, cancelled_at, cancel_reason)
        values ('${l}', '2026-12-28', '2026-12-29', 'Fine anno', 'cancelled', '${uid('Massimiliano')}', now(), 'Servizio straordinario')`);
  await openApp(page, 'Luca Testa');
  await openLeave(page);
  await expect(page.getByText(t('Per annullarle chiedi al coordinatore.'))).toBeVisible();
  const cancelled = page.getByRole('listitem').filter({ hasText: 'Fine anno' });
  await expect(cancelled).toContainText(t('Annullate'));
  await expect(cancelled).toContainText('Servizio straordinario');
});

test('TC-351 [T-20] M-25: card "Ferie · Luca Testa" con Approva', async ({ page }) => {
  await openApp(page, 'Massimiliano', { mfa: true });
  await goTab(page, 'Approva');
  await expect(page.getByRole('heading', { name: t('Da approvare') })).toBeVisible();
  const card = page.getByRole('article', { name: t('Ferie · {nome}', { nome: 'Luca Testa' }) });
  await expect(card).toContainText('Impegno familiare');
  await card.getByRole('button', { name: t('Approva') }).click();
  await expect(card).toHaveCount(0);
  expect(sql<{ s: string }>(`select status::text s from leave_requests where profile_id = '${uid('Luca Testa')}'`)[0]!.s).toBe('approved');
});
