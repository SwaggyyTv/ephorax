// TC-257 [T-06] admin: codice MFA prima della sezione admin (08 M-01b, Navigazione; 03).
import { expect, test } from '@playwright/test';
import { emailOf, ensureTotp, exec, installed, PASSWORD, resetDb, setNow, SEED_NOW, t, expectTabs, totp, uid } from './_pwa';

test.beforeEach(async ({ page }) => {
  resetDb();
  await setNow(SEED_NOW, page);
  await installed(page.context());
});

const CODE = "Inserisci il codice a 6 cifre dell'app di autenticazione.";

async function passwordOnly(page: import('@playwright/test').Page, name: string) {
  await page.goto('/');
  await page.getByLabel(t('Email')).fill(emailOf(name));
  await page.getByLabel(t('Password')).fill(PASSWORD());
  await page.getByRole('button', { name: t('Accedi') }).click();
}

test('TC-257 [T-06] senza codice schede da operatore; con codice Pianifica · Approva · Ore · Chat · Altro; Altro mostra Sezione', async ({ page }) => {
  const secret = await ensureTotp('Massimiliano');
  await passwordOnly(page, 'Massimiliano');
  await expect(page.getByLabel(t(CODE))).toBeVisible();
  await expect(page.getByText(t('Hai perso il telefono con l\'app di autenticazione? Chiedi a un altro admin di azzerare la verifica.'))).toBeVisible();
  // senza codice: resta operatore (Massimiliano lavora sui turni)
  await page.getByRole('button', { name: t('Chiudi') }).click(); // D-31
  await expectTabs(page, ['Turni', 'Timbra', 'Spese', 'Chat', 'Altro']);
  await page.getByRole('tab', { name: t('Altro') }).click();
  await page.getByRole('radio', { name: t('Admin') }).or(page.getByRole('button', { name: t('Admin') })).first().click();
  await page.getByLabel(t(CODE)).fill(totp(secret));
  await page.keyboard.press('Enter');
  await expectTabs(page, ['Pianifica', 'Approva', 'Ore', 'Chat', 'Altro']);
  await page.getByRole('tab', { name: t('Altro') }).click();
  await expect(page.getByText(t('Sezione'))).toBeVisible();
});

test('TC-257 [T-06] admin senza works_shifts e senza codice vede solo Esci', async ({ page }) => {
  exec(`update profiles set works_shifts = false where id = '${uid('Sara Marini')}'`);
  await ensureTotp('Sara Marini');
  await passwordOnly(page, 'Sara Marini');
  await expect(page.getByLabel(t(CODE))).toBeVisible();
  await expect(page.getByRole('tab')).toHaveCount(0);
  await expect(page.getByRole('button', { name: t('Esci') })).toBeVisible();
});

test('TC-257 [T-06] admin senza MFA configurata: rimanda al pannello', async ({ page }) => {
  exec(`delete from auth.mfa_factors where user_id = '${uid('Sara Marini')}'`);
  await passwordOnly(page, 'Sara Marini');
  await expect(page.getByText(t('Configura la verifica in due passaggi dal pannello sul computer, poi torna qui.'))).toBeVisible();
});
