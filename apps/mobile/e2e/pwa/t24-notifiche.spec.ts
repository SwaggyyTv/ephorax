// T-24 notifiche in app (08 M-21, M-02; 11). TC-371 TC-373
import { expect, test } from '@playwright/test';
import { goTab, notify, openApp, resetDb, setNow, SEED_NOW, shiftId, sql, t, TID, uid } from './_pwa';

test.beforeEach(async ({ page }) => {
  resetDb();
  await setNow(SEED_NOW, page);
});

test('TC-371 [T-24] tre non lette: pallino, grassetto, tocco apre il link e segna letta, Segna tutte come lette', async ({ page }) => {
  const s4 = shiftId('VIP-A', '2026-11-27');
  await notify('Luca Testa', 'shift_changed', { shift_id: s4 }, '2026-11-26 06:00+00');
  await notify('Luca Testa', 'shift_assigned', { shift_id: s4 }, '2026-11-26 06:10+00');
  await notify('Luca Testa', 'leave_decided', { leave_id: sql<{ id: string }>(`select id from leave_requests where profile_id = '${uid('Luca Testa')}'`)[0]!.id, approved: true }, '2026-11-26 06:20+00');
  await openApp(page, 'Luca Testa');
  await goTab(page, 'Turni');
  await expect(page.getByTestId(TID.bellDot)).toBeVisible();
  await page.getByTestId(TID.bell).click();
  const items = page.getByRole('listitem');
  await expect(items).toHaveCount(3);
  for (const i of await items.all()) expect(Number(await i.evaluate((el) => getComputedStyle(el.querySelector('*') ?? el).fontWeight))).toBeGreaterThanOrEqual(600);
  // la più vecchia (shift_changed) porta a /turni/{s4}
  await items.last().click();
  await expect(page).toHaveURL(new RegExp(`/turni/${s4}`));
  expect(sql(`select 1 from notifications where profile_id = '${uid('Luca Testa')}' and read_at is null`)).toHaveLength(2);
  await page.goBack();
  await page.getByRole('button', { name: t('Segna tutte come lette') }).click();
  await expect.poll(() => sql(`select 1 from notifications where profile_id = '${uid('Luca Testa')}' and read_at is null`).length).toBe(0);
  await goTab(page, 'Turni');
  await expect(page.getByTestId(TID.bellDot)).toHaveCount(0);
});

test('TC-373 [T-24] PWA senza permesso notifiche: riquadro rosso fisso con Attiva', async ({ browser }) => {
  const ctx = await browser.newContext({ ...test.info().project.use, permissions: ['geolocation'] }); // notifications non concesso
  await ctx.addInitScript(() => {
    Object.defineProperty(window, 'Notification', { value: Object.assign(function () {}, { permission: 'denied', requestPermission: async () => 'denied' }) });
  });
  const page = await ctx.newPage();
  await setNow(SEED_NOW, page);
  await openApp(page, 'Marco Polo');
  await goTab(page, 'Timbra');
  const box = page.getByTestId(TID.notificationsOffBox);
  await expect(box).toContainText(t('Notifiche spente: non riceverai SOS e conferme del team leader'));
  await expect(box).toHaveAttribute('data-tone', 'bad');
  await expect(box.getByRole('button', { name: t('Attiva') })).toBeVisible();
  await expect(box.getByRole('button', { name: t('Chiudi') })).toHaveCount(0); // fisso
  await ctx.close();
});
