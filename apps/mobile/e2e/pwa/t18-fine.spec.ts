// T-18 fine turno con conferma del TL (08 M-05, M-07, M-09; R-30). TC-61 TC-335 TC-336
import { expect, test, type Page } from '@playwright/test';
import { goTab, moveTo, openApp, resetDb, secondPhone, setNow, SEED_NOW, t, TID } from './_pwa';

test.beforeEach(async ({ page, context }) => {
  resetDb();
  await setNow(SEED_NOW, page);
  await moveTo(context, 'VIP-A', 10);
  await openApp(page, 'Marco Polo'); // timbratura aperta su s3 → Timbra
});

async function requestEnd(page: Page) {
  await page.getByRole('button', { name: t('Fine turno') }).click();
  const sheet = page.getByRole('dialog', { name: t('Terminare il turno?') });
  await expect(sheet).toContainText(/VIP-A · .+ lavorate e .+ di pausa fino ad ora\. La richiesta va al team leader, che deve confermarla\./);
  await sheet.getByRole('button', { name: t('Conferma fine turno') }).click();
}

async function giuliaService(browser: import('@playwright/test').Browser) {
  const g = await secondPhone(browser);
  await setNow(SEED_NOW, g.page);
  await openApp(g.page, 'Giulia Bianchi');
  await goTab(g.page, 'Servizio');
  return g;
}

const REQUESTED = 'Fine turno richiesta alle {ora}. In attesa che il team leader {nome} la confermi. Intanto il turno resta aperto.';

test('TC-61 [T-18] Pausa → Riprendi → Fine turno → "Fine turno richiesta"', async ({ page }) => {
  await page.getByRole('button', { name: t('Pausa') }).click();
  await setNow('2026-11-26 07:50', page); // la pausa deve durare (break_end_after_start)
  await page.getByRole('button', { name: t('Riprendi') }).click();
  await requestEnd(page);
  await expect(page.getByTestId(TID.endRequestedBox)).toHaveText(t(REQUESTED, { ora: '07:50', nome: 'Giulia Bianchi' }));
});

test('TC-335 [T-18] con richiesta: Pausa disabilitata, Annulla richiesta; dopo la conferma card verde e Report del turno', async ({ page, browser }) => {
  await requestEnd(page);
  await expect(page.getByRole('button', { name: t('Pausa') })).toBeDisabled();
  await expect(page.getByRole('button', { name: t('Annulla richiesta') })).toBeVisible();
  await expect(page.getByTestId(TID.endRequestedBox)).toContainText(t(REQUESTED, { ora: '07:40', nome: 'Giulia Bianchi' }));
  const g = await giuliaService(browser);
  const card = g.page.getByTestId(TID.endRequestCard('Marco Polo'));
  await expect(card).toContainText(t('{nome} chiede di terminare', { nome: 'Marco Polo' }));
  await card.getByRole('button', { name: t('Conferma') }).click();
  await g.ctx.close();
  const done = page.getByTestId(TID.shiftDoneCard);
  await expect(done).toContainText(/Turno concluso\. 07:28 → 07:40 · 0 h 12/);
  await expect(done).toContainText(t('Fine turno confermata dal team leader'));
  await expect(done.getByRole('button', { name: t('Report del turno') })).toBeVisible();
});

test('TC-336 [T-18] Giulia: Non ancora → la card sparisce; Marco vede "Il team leader ti chiede di restare in servizio."', async ({ page, browser }) => {
  await requestEnd(page);
  const g = await giuliaService(browser);
  const card = g.page.getByTestId(TID.endRequestCard('Marco Polo'));
  await card.getByRole('button', { name: t('Non ancora') }).click();
  await expect(card).toHaveCount(0);
  await g.ctx.close();
  await expect(page.getByText(t('Il team leader ti chiede di restare in servizio.'))).toBeVisible();
});
