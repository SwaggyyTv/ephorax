// T-15 I miei turni e scheda turno (08 M-02, M-03 Gestione; 03; D-25). TC-309 TC-310
import { expect, test, type Page } from '@playwright/test';
import { openApp, resetDb, setNow, SEED_NOW, shiftId, t, TID, goTab } from './_pwa';

test.beforeAll(() => resetDb());
test.beforeEach(async ({ page }) => setNow(SEED_NOW, page));

const block = (page: Page, title: string) => page.getByRole('region', { name: new RegExp(`^${t(title)}$`, 'i') });

test('TC-309 [T-15] Luca: card di s4 e scheda con tutti i blocchi', async ({ page }) => {
  // preparazione: il seed lascia vuoto il registro (seed.sql), la Cronologia di s4 ha bisogno del cambio Sara → Luca
  // già applicato; la riga è quella che scrive respond_swap (0012_swap.sql, swap_payload)
  const { exec, uid } = await import('../../../../e2e-support');
  const s4 = shiftId('VIP-A', '2026-11-27');
  exec(`insert into audit_log (at, actor_id, action, entity, entity_id, after) values ('2026-11-25 10:00+00', '${uid('Luca Testa')}', 'swap.applied', 'shifts', '${s4}', swap_payload('${s4}', '${uid('Sara Marini')}', '${uid('Luca Testa')}'))`);
  await openApp(page, 'Luca Testa');
  await goTab(page, 'Turni');
  await expect(page.getByRole('heading', { name: t('I miei turni') })).toBeVisible();
  const card = page.getByTestId(TID.shiftCard(shiftId('VIP-A', '2026-11-27')));
  await expect(card).toContainText('VIP-A');
  await expect(card).toContainText('Ven 27');
  await expect(card).toContainText('07:30 → 19:30');
  await expect(card).toContainText('Team leader: Giulia Bianchi');
  await expect(card).toContainText(/Con te: Marco/);
  await expect(card).toContainText(t('Dettagli ›'));
  await card.click();
  await expect(page.getByRole('link', { name: t('‹ Turni') }).or(page.getByRole('button', { name: t('‹ Turni') })).first()).toBeVisible();
  await expect(block(page, 'Cosa succede')).toContainText(t('Puoi timbrare entro {r} m dal punto di servizio', { r: 150 }));
  const dove = block(page, 'Dove');
  await expect(dove).toContainText('Hotel Principe');
  await expect(dove.getByTestId(TID.radiusSchema)).toBeVisible();
  await expect(dove.getByText(t('raggio {r} m', { r: 150 }))).toBeVisible();
  await expect(dove.getByRole('link', { name: t('Apri in Mappe') }).or(dove.getByRole('button', { name: t('Apri in Mappe') })).first()).toBeVisible();
  await expect(block(page, 'Il team')).toContainText('(tu)');
  await expect(block(page, 'Il team')).toContainText('K9 · Max');
  await expect(block(page, 'Requisiti')).toContainText(/Per te: Porto d'armi scade il/);
  await expect(block(page, 'Note del turno')).toBeVisible();
  await expect(block(page, 'Cronologia')).toContainText('Cambio concordato: Sara Marini → Luca Testa');
});

test('TC-310 [T-15] s3: admin "Gestione del turno…"', async ({ page }) => {
  await openApp(page, 'Massimiliano', { mfa: true });
  await page.goto(`/turni/${shiftId('VIP-A', '2026-11-26')}`);
  await expect(page.getByText(t('Gestione del turno. Li vedi perché sei admin.'))).toBeVisible();
  await expect(page.getByRole('button', { name: t('Modifica turno') })).toBeVisible();
  await expect(page.getByRole('button', { name: t('Rimuovi turno') })).toBeVisible();
});

test('TC-310 [T-15] s3: Giulia TL "Gestione del servizio…" con Termina turno', async ({ page }) => {
  await openApp(page, 'Giulia Bianchi');
  await page.goto(`/turni/${shiftId('VIP-A', '2026-11-26')}`);
  await expect(page.getByText(t('Gestione del servizio. Li vedi perché sei il team leader di questo turno.'))).toBeVisible();
  await expect(page.getByRole('button', { name: t('Termina turno') })).toBeVisible();
  await expect(page.getByRole('button', { name: t('Chiedi cambio turno') })).toHaveCount(0); // s3 è iniziato
});

test('TC-310 [T-15] s3 per Luca: solo il testo; Chiedi cambio turno solo su s4 non iniziato', async ({ page }) => {
  await openApp(page, 'Luca Testa');
  await page.goto(`/turni/${shiftId('VIP-A', '2026-11-26')}`);
  await expect(page.getByText(t('Solo gli admin e il team leader di questo turno possono gestirlo. Tu puoi chiedere un cambio turno.'))).toBeVisible();
  await expect(page.getByRole('button', { name: t('Chiedi cambio turno') })).toHaveCount(0);
  await page.goto(`/turni/${shiftId('VIP-A', '2026-11-27')}`);
  await expect(page.getByRole('button', { name: t('Chiedi cambio turno') })).toBeVisible();
});
