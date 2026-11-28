// TC-395 [T-31] M-25 Approva e M-26 decisione della nota (08 M-25, M-26; R-75, R-76).
import { expect, test } from '@playwright/test';
import { exec, goTab, openApp, resetDb, setNow, SEED_NOW, sql, t } from './_pwa';

test.beforeAll(() => resetDb());

test('TC-395 [T-31] nota di Giulia: togli Taxi → Approva 1 spese; poi tutto approvato', async ({ page }) => {
  await setNow(SEED_NOW, page);
  await openApp(page, 'Massimiliano', { mfa: true });
  await goTab(page, 'Approva');
  await expect(page.getByRole('article', { name: t('Nota spese · {nome}', { nome: 'Sara Marini' }) })).toBeVisible();
  const notSent = page.getByRole('article', { name: t('Nota non inviata · {nome}', { nome: 'Luca Testa' }) });
  await expect(notSent).toContainText(t('{n} spese in bozza', { n: 1 }));
  await expect(notSent.getByRole('button', { name: t('Sollecita invio') })).toBeVisible();
  await page.getByRole('article', { name: t('Nota spese · {nome}', { nome: 'Giulia Bianchi' }) }).getByRole('link', { name: t('Apri e decidi ›') }).or(
    page.getByRole('article', { name: t('Nota spese · {nome}', { nome: 'Giulia Bianchi' }) }).getByRole('button', { name: t('Apri e decidi ›') }),
  ).first().click();
  await expect(page.getByRole('link', { name: t('‹ Da approvare') }).or(page.getByRole('button', { name: t('‹ Da approvare') })).first()).toBeVisible();
  for (const l of ['Selezionate', 'Da rimborsare all\'operatore', 'Da fatturare al VIP']) await expect(page.getByText(t(l)).first()).toBeVisible();
  await expect(page.getByText(/VIP-A · .+ · anticipata per il VIP/)).toBeVisible();
  // scontrino a tutto schermo
  await page.getByRole('img', { name: /scontrino/i }).first().click();
  await expect(page.getByRole('dialog').getByRole('img')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('checkbox', { name: /Taxi/ }).uncheck();
  await page.getByRole('button', { name: t('Approva {n} spese', { n: 1 }) }).click();
  await expect.poll(() => sql<{ s: string }>(`select e.status::text s from expenses e join profiles p on p.id = e.profile_id where p.full_name = 'Giulia Bianchi' and e.category = 'Taxi'`)[0]?.s).toBe('rejected');
  // approvate le altre richieste: card verde "Tutto approvato"
  exec(`update expense_reports set status = 'approved', decided_at = now() where status = 'sent'`);
  exec(`update leave_requests set status = 'approved', decided_at = now() where status = 'pending'`);
  exec(`delete from expenses where status = 'draft'`);
  await page.reload();
  await goTab(page, 'Approva');
  await expect(page.getByText(t('Tutto approvato'))).toBeVisible();
});
