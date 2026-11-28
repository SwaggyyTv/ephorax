// T-07 MFA TOTP del pannello (09 A-01, Struttura comune; 15 Accesso). TC-266 TC-267
import { expect, test } from '@playwright/test';
import { emailOf, exec, PASSWORD, resetDb, setNow, SEED_NOW, sql, t, totp, uid } from '../../../e2e-support';

test.beforeAll(() => resetDb());
test.beforeEach(async ({ page }) => setNow(SEED_NOW, page));

test('TC-266 [T-07] primo accesso admin: QR code e campo codice; con il codice giusto la sessione è aal2', async ({ page }) => {
  exec(`delete from auth.mfa_factors where user_id = '${uid('Sara Marini')}'`);
  await page.goto('/');
  await page.getByLabel(t('Email')).fill(emailOf('Sara Marini'));
  await page.getByLabel(t('Password')).fill(PASSWORD());
  await page.getByRole('button', { name: t('Accedi') }).click();
  const qr = page.getByRole('img', { name: /QR/i });
  await expect(qr).toBeVisible();
  // il segreto si legge dall'URI otpauth del QR (attributo o testo "inserisci a mano")
  const secret = await page.evaluate(() => {
    const el = document.querySelector('[data-otpauth], [data-secret]');
    const uri = el?.getAttribute('data-otpauth') ?? '';
    return el?.getAttribute('data-secret') ?? new URL(uri).searchParams.get('secret') ?? '';
  });
  expect(secret).toMatch(/^[A-Z2-7]{16,}$/);
  await page.getByLabel(t("Inserisci il codice a 6 cifre dell'app di autenticazione.")).fill(totp(secret));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('link', { name: t('Calendario') })).toBeVisible();
  const aal = await page.evaluate(() => {
    const k = Object.keys(localStorage).find((x) => x.includes('auth-token'));
    const tok = k ? (JSON.parse(localStorage.getItem(k)!) as { access_token: string }).access_token : '';
    return JSON.parse(atob(tok.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/'))).aal as string;
  });
  expect(aal).toBe('aal2');
  expect(sql(`select 1 from auth.mfa_factors where user_id = '${uid('Sara Marini')}' and status = 'verified'`)).toHaveLength(1);
});

test('TC-267 [T-07] sessione aal1 su un\'azione che cambia dati: il pannello chiede il codice', async ({ page }) => {
  // l'admin ha già un fattore verificato ma la sessione è solo password (aal1)
  const { ensureTotp } = await import('../../../e2e-support');
  await ensureTotp('Massimiliano');
  await page.goto('/');
  await page.getByLabel(t('Email')).fill(emailOf('Massimiliano'));
  await page.getByLabel(t('Password')).fill(PASSWORD());
  await page.getByRole('button', { name: t('Accedi') }).click();
  await expect(page.getByLabel(t("Inserisci il codice a 6 cifre dell'app di autenticazione."))).toBeVisible();
  await expect(page.getByRole('link', { name: t('Calendario') })).toHaveCount(0);
});
