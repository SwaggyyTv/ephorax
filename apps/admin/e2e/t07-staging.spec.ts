// TC-273 [T-07] admin entra sul pannello di staging (14 T-07; D-24). Accesso esterno: gira con ADMIN_STAGING_URL
// e le credenziali di staging date da Andrea (secret STAGING_ADMIN_EMAIL, STAGING_ADMIN_PASSWORD, STAGING_ADMIN_TOTP).
import { expect, test } from '@playwright/test';
import { t, totp, TID } from '../../../e2e-support';
import { expectSecurityHeaders } from './_headers-check';

const URL_ = process.env.ADMIN_STAGING_URL ?? 'https://ephorax-admin-staging.k9pro.workers.dev';
const need = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`manca ${k} (accesso staging, vedi sviluppo/PER-ANDREA.md)`);
  return v;
};

test('TC-273 [T-07] login admin su ephorax-admin-staging.k9pro.workers.dev: tutte le voci e intestazioni', async ({ page }) => {
  await expectSecurityHeaders(URL_);
  await page.goto(URL_);
  await page.getByLabel(t('Email')).fill(need('STAGING_ADMIN_EMAIL'));
  await page.getByLabel(t('Password')).fill(need('STAGING_ADMIN_PASSWORD'));
  await page.getByRole('button', { name: t('Accedi') }).click();
  await page.getByLabel(t("Inserisci il codice a 6 cifre dell'app di autenticazione.")).fill(totp(need('STAGING_ADMIN_TOTP')));
  await page.keyboard.press('Enter');
  for (const v of ['Calendario', 'Operatori', 'Cani e binomi', 'Ferie', 'Ore', 'Note spese', 'Report', 'Registro', 'Impostazioni'])
    await expect(page.getByTestId(TID.sidebar).getByRole('link', { name: t(v) })).toBeVisible();
});
