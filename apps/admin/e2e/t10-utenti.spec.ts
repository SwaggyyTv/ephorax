// TC-289 [T-10] Impostazioni → Utenti (09 A-13 Utenti, A-06; 07 invite-user resend, reset-mfa).
import { expect, test } from '@playwright/test';
import { ensureTotp, login, resetDb, setNow, SEED_NOW, sql, stack, t, uid } from '../../../e2e-support';

test.beforeAll(() => resetDb());
test.beforeEach(async ({ page }) => {
  await setNow(SEED_NOW, page);
  await login(page, 'Massimiliano', { mfa: true });
  await page.goto('/impostazioni?tab=utenti');
});

test('TC-289 [T-10] reinvia invito: email nella casella di prova', async ({ page }) => {
  const box = async () =>
    ((await (await fetch(`${stack().INBUCKET_URL ?? 'http://127.0.0.1:54324'}/api/v1/messages`)).json()) as { messages_count?: number; total?: number });
  const before = (await box()).total ?? 0;
  await page.getByRole('row', { name: /Luca Testa/ }).getByRole('button', { name: /reinvi/i }).click(); // A-13: reinvio invito (D-42)
  await expect(page.getByRole('status').filter({ hasText: t('Invito inviato') })).toBeVisible(); // attesa della risposta prima di contare
  expect((await box()).total ?? 0).toBeGreaterThan(before);
});

test('TC-289 [T-10] Azzera verifica in due passaggi su Sara: conferma con il testo di A-13', async ({ page }) => {
  await ensureTotp('Sara Marini');
  await page.getByRole('row', { name: /Sara Marini/ }).getByRole('button', { name: t('Azzera verifica in due passaggi') }).click();
  const d = page.getByRole('dialog');
  await expect(d.getByText(t("Al prossimo accesso {nome} dovrà configurare di nuovo l'app di autenticazione.", { nome: 'Sara Marini' }))).toBeVisible();
  await d.getByRole('button', { name: t('Azzera verifica in due passaggi') }).click();
  await expect.poll(() => sql(`select 1 from auth.mfa_factors where user_id = '${uid('Sara Marini')}'`).length).toBe(0);
});

test('TC-289 [T-10] la propria scheda: Attivo e Ruolo non modificabili, Azzera non presente', async ({ page }) => {
  const me = page.getByRole('row', { name: /Massimiliano/ });
  await expect(me.getByRole('button', { name: t('Azzera verifica in due passaggi') })).toHaveCount(0);
  await page.goto(`/operatori/scheda?id=${uid('Massimiliano')}`);
  await expect(page.getByLabel(t('Attivo'))).toBeDisabled();
  await expect(page.getByLabel(t('Ruolo di sistema'))).toBeDisabled();
});
