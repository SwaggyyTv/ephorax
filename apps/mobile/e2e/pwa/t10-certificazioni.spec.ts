// TC-422 [T-10] M-20 Certificazioni (08 M-20): Luca "In scadenza"; Marco K9 "Nessuna scadenza" e la card del suo cane.
import { expect, test } from '@playwright/test';
import { goTab, openApp, resetDb, setNow, SEED_NOW, t } from './_pwa';

test.beforeAll(() => resetDb());
test.beforeEach(async ({ page }) => setNow(SEED_NOW, page));

async function openCerts(page: import('@playwright/test').Page) {
  await goTab(page, 'Altro');
  await page.getByRole('button', { name: t('Certificazioni') }).or(page.getByRole('link', { name: t('Certificazioni') })).first().click();
}

test('TC-422 [T-10] Luca: porto d\'armi "In scadenza", scade il 30/11', async ({ page }) => {
  await openApp(page, 'Luca Testa');
  await openCerts(page);
  const card = page.getByRole('article', { name: new RegExp(t("Porto d'armi")) });
  await expect(card.getByText(t('In scadenza'))).toBeVisible();
  await expect(card.getByText(t('Scade il {data}', { data: '30/11/2026' }))).toBeVisible();
});

test('TC-422 [T-10] Marco: K9 "Nessuna scadenza" e "Il mio cane: Max · Antidroga · Patrol · Protezione · Operativo"', async ({ page }) => {
  await openApp(page, 'Marco Polo');
  await openCerts(page);
  await expect(page.getByRole('article', { name: /K9/ }).getByText(t('Nessuna scadenza'))).toBeVisible();
  await expect(page.getByText('Il mio cane: Max · Antidroga · Patrol · Protezione · Operativo')).toBeVisible();
});
