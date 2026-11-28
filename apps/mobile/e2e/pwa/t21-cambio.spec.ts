// T-21 cambio turno (08 M-02, M-04; R-60…R-63). TC-68 TC-356
import { expect, test } from '@playwright/test';
import { openApp, resetDb, secondPhone, setNow, SEED_NOW, shiftId, t, TID } from './_pwa';

test.beforeEach(async ({ page }) => {
  resetDb();
  await setNow(SEED_NOW, page);
});

test('TC-68 [T-21] Chiedi cambio K9 (s5 di Davide) → bloccati in rosso, idonei in verde', async ({ page }) => {
  await openApp(page, 'Davide Ricci');
  await page.goto(`/turni/${shiftId('Evento Milano', '2026-11-27')}`);
  await page.getByRole('button', { name: t('Chiedi cambio turno') }).click();
  const sheet = page.getByRole('dialog', { name: t('Con chi cambi?') });
  await expect(sheet).toContainText(t('Questo turno richiede un binomio K9.'));
  // non K9: bloccati, Scegli disattivato
  const luca = sheet.getByRole('listitem').filter({ hasText: 'Luca Testa' });
  await expect(luca).toContainText(/Bloccato: /);
  await expect(luca.getByText(/Bloccato: /)).toHaveAttribute('data-tone', 'bad');
  await expect(luca.getByRole('button', { name: t('Scegli') })).toBeDisabled();
  // Marco è K9 con Max: idoneo o con avvisi, mai bloccato per il cane
  const marco = sheet.getByRole('listitem').filter({ hasText: 'Marco Polo' });
  await expect(marco.getByRole('button', { name: t('Scegli') })).toBeEnabled();
  const ok = sheet.getByText(t('Idoneo'));
  if ((await ok.count()) > 0) await expect(ok.first()).toHaveAttribute('data-tone', 'ok');
});

test('TC-356 [T-21] Luca chiede a Sara: toast, riquadro "Cambio in attesa", Sara Accetta/Rifiuta, tocco → M-03', async ({ page, browser }) => {
  const s4 = shiftId('VIP-A', '2026-11-27');
  await openApp(page, 'Luca Testa');
  await page.goto(`/turni/${s4}`);
  await page.getByRole('button', { name: t('Chiedi cambio turno') }).click();
  await page.getByRole('dialog').getByRole('listitem').filter({ hasText: 'Sara Marini' }).getByRole('button', { name: t('Scegli') }).click();
  await expect(page.getByText(t('Richiesta inviata a {nome}', { nome: 'Sara Marini' }))).toBeVisible();
  await page.getByRole('tab', { name: new RegExp(t('Turni')) }).click(); // Luca ha s3 aperto: l'app parte da Timbra
  const mine = page.getByTestId(TID.swapBox);
  await expect(mine).toContainText(t('Cambio in attesa. Hai chiesto a {nome} di prendere {progetto}, {giorno}.', { nome: 'Sara Marini', progetto: 'VIP-A', giorno: 'Ven 27' }));
  await expect(mine.getByRole('button', { name: t('Annulla richiesta') })).toBeVisible();
  const s = await secondPhone(browser);
  await setNow(SEED_NOW, s.page);
  await openApp(s.page, 'Sara Marini', { mfa: true });
  const { switchSection } = await import('./_pwa');
  await switchSection(s.page, 'Operatore');
  await s.page.getByRole('tab', { name: new RegExp(t('Turni')) }).click();
  const req = s.page.getByTestId(TID.swapBox);
  await expect(req).toContainText(/Luca Testa ti chiede di prendere VIP-A, Ven 27 07:30\./);
  await expect(req.getByRole('button', { name: t('Accetta') })).toBeVisible();
  await expect(req.getByRole('button', { name: t('Rifiuta') })).toBeVisible();
  await req.click({ position: { x: 10, y: 10 } });
  await expect(s.page).toHaveURL(new RegExp(`/turni/${s4}`));
  await s.ctx.close();
});
