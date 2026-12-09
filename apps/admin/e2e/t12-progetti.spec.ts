// TC-294 [T-12] mappa Leaflet del progetto (09 A-13 Progetti; D-25): punto, cerchio del raggio, coordinate a mano,
// attribuzione "© OpenStreetMap"; nessuna richiesta di rete oltre Supabase e tile.openstreetmap.org.
import { expect, test } from '@playwright/test';
import { login, resetDb, setNow, SEED_NOW, stack, t, TID } from '../../../e2e-support';

test.beforeAll(() => resetDb());

test('TC-294 [T-12] modale progetto: clic sulla mappa, cursore del raggio, coordinate a mano', async ({ page, baseURL }) => {
  const hosts = new Set<string>();
  page.on('request', (r) => hosts.add(new URL(r.url()).host));
  await setNow(SEED_NOW, page);
  await login(page, 'Massimiliano', { mfa: true });
  await page.goto('/impostazioni?tab=progetti');
  await page.getByRole('row', { name: /VIP-A/ }).click();
  const m = page.getByRole('dialog');
  const map = m.getByTestId(TID.projectMap);
  await expect(map).toBeVisible();
  await expect(map.getByText('© OpenStreetMap')).toBeVisible();
  const lat = m.getByLabel(t('Latitudine'));
  const before = await lat.inputValue();
  const box = (await map.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.3);
  await expect(lat).not.toHaveValue(before);
  await expect(map.locator('.leaflet-marker-icon')).toHaveCount(1);
  const circle = map.locator('path.leaflet-interactive');
  await expect(circle).toHaveCount(1);
  const d0 = await circle.getAttribute('d');
  await m.getByLabel(t('Raggio')).fill('600');
  await expect.poll(() => circle.getAttribute('d')).not.toBe(d0);
  await lat.fill('45.5');
  await m.getByLabel(t('Longitudine')).fill('9.2');
  await m.getByLabel(t('Longitudine')).blur();
  await expect(map.locator('.leaflet-marker-icon')).toHaveCount(1);
  const allowed = new Set([new URL(baseURL!).host, new URL(stack().API_URL!).host]);
  const others = [...hosts].filter((h) => !allowed.has(h) && !/(^|\.)(tile|nominatim)\.openstreetmap\.org$/.test(h));
  expect(others).toEqual([]);
});
