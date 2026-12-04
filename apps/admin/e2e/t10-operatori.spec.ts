// T-10 operatori dal pannello (09 A-05, A-06; R-81; D-26 export statico). TC-89c TC-287
import { expect, test } from '@playwright/test';
import { login, resetDb, setNow, SEED_NOW, sql, t, TID, uid } from '../../../e2e-support';

test.beforeAll(() => resetDb());
test.beforeEach(async ({ page }) => {
  await setNow(SEED_NOW, page);
  await login(page, 'Massimiliano', { mfa: true });
});

test('TC-89c [T-10] /operatori/scheda?id={Luca} aperto direttamente → scheda di Luca (export statico)', async ({ page }) => {
  await page.goto(`/operatori/scheda?id=${uid('Luca Testa')}`);
  await expect(page.getByRole('heading', { name: 'Luca Testa' })).toBeVisible();
  await expect(page.getByRole('link', { name: t('‹ Operatori') })).toBeVisible();
  for (const tab of ['Scheda', 'Turni', 'Ore e report', 'Spese', 'Ferie']) await expect(page.getByRole('tab', { name: t(tab) })).toBeVisible();
});

test('TC-287 [T-10] crea un operatore (nome e cognome, D-64.2): compare in tabella col nome completo', async ({ page }) => {
  await page.goto('/operatori');
  await page.getByRole('button', { name: t('Nuovo operatore') }).click();
  const m = page.getByRole('dialog');
  // D-64.2: nome e cognome separati
  await m.getByLabel(t('Nome'), { exact: true }).fill('Paolo');
  await m.getByLabel(t('Cognome'), { exact: true }).fill('Neri');
  await m.getByLabel(t('Email')).fill(`paolo.neri+${Date.now()}@example.invalid`);
  await m.getByLabel(t('Telefono')).fill('+39 333 000 0001');
  await m.getByRole('button', { name: t('Salva') }).click();
  await expect(page.getByRole('row', { name: /Paolo Neri/ })).toBeVisible();
});

test('TC-287 [T-10] modifica il telefono: "Salvato"; certificazione con scadenza; chip dei quattro colori', async ({ page }) => {
  await page.goto(`/operatori/scheda?id=${uid('Luca Testa')}`);
  await page.getByLabel(t('Telefono')).fill('+39 347 111 2222');
  await page.getByLabel(t('Telefono')).blur();
  await expect(page.getByText(t('Salvato'))).toBeVisible();
  expect(sql<{ phone: string }>(`select phone from profiles where id = '${uid('Luca Testa')}'`)[0]!.phone).toBe('+39 347 111 2222');
  await page.goto('/operatori');
  const marco = page.getByRole('row', { name: /Marco Polo/ });
  const luca = page.getByRole('row', { name: /Luca Testa/ });
  // Marco: k9 senza scadenza (verde), patente con scadenza valida (grigio); Luca: porto d'armi ven 27/11 (ambra). D-42
  await expect(marco.getByTestId(TID.certChip('k9'))).toHaveAttribute('data-status', 'none');
  await expect(marco.getByTestId(TID.certChip('driving_license'))).toHaveAttribute('data-status', 'valid');
  await expect(luca.getByTestId(TID.certChip('driving_license'))).toHaveAttribute('data-status', 'valid');
  await expect(luca.getByTestId(TID.certChip('gun_license'))).toHaveAttribute('data-status', 'expiring');
  await expect(luca.getByTestId(TID.certChip('gun_license'))).toContainText(t('scade 27/11'));
  // certificazione scaduta → rosso
  await page.goto(`/operatori/scheda?id=${uid('Luca Testa')}`);
  await page.getByLabel(t('Patente')).check();
  await page.getByLabel(t('Scadenza'), { exact: false }).last().fill('2026-11-01');
  await page.keyboard.press('Tab');
  await expect(page.getByText(t('Salvato'))).toBeVisible();
  await page.goto('/operatori');
  await expect(page.getByRole('row', { name: /Luca Testa/ }).getByTestId(TID.certChip('driving_license'))).toHaveAttribute('data-status', 'expired');
});

test('TC-287 [T-10] disattivare chi ha turni futuri: avviso con il numero di turni', async ({ page }) => {
  const n = sql<{ n: number }>(
    `select count(*)::int n from shift_assignments a join shifts s on s.id = a.shift_id where a.profile_id = '${uid('Luca Testa')}' and s.starts_at > '2026-11-26 06:40+00' and s.deleted_at is null`,
  )[0]!.n;
  expect(n).toBeGreaterThan(0);
  await page.goto(`/operatori/scheda?id=${uid('Luca Testa')}`);
  await page.getByLabel(t('Attivo')).uncheck();
  await expect(page.getByText(t('Ha {n} turni in programma: toglilo dai turni o assegna un sostituto.', { n }))).toBeVisible();
});
