// TC-372 [T-24] service worker e link diretti (11; 02 Target iPhone). La push simulata si prova in Chromium, perché
// Playwright espone i service worker solo lì (DECISIONI); i link diretti anche in WebKit.
import { expect, test } from '@playwright/test';
// tipi minimi del contesto del service worker (il tsconfig dei test usa la lib DOM, non WebWorker)
declare const self: { registration: { getNotifications(): Promise<unknown[]> }; dispatchEvent(e: Event): boolean };
declare const PushEvent: new (type: string, init: { data: string }) => Event;
declare const NotificationEvent: new (type: string, init: { notification: unknown }) => Event;
import { openApp, resetDb, setNow, SEED_NOW, shiftId } from './_pwa';

test.beforeAll(() => resetDb());

test('TC-372 [T-24] apertura diretta di /turni/{id} e /sos/{id}: nessun 404 (fallback SPA)', async ({
  page,
  baseURL,
}) => {
  const s4 = shiftId('VIP-A', '2026-11-27');
  for (const p of [`/turni/${s4}`, '/sos/00000000-0000-0000-0000-000000000000']) {
    const r = await page.request.get(new URL(p, baseURL).toString());
    expect(r.status(), p).toBeLessThan(400);
    expect(await r.text()).toMatch(/<html/i);
  }
});

test.describe('push nel service worker (Chromium)', () => {
  // browserName non si può scegliere dentro un describe: il progetto chromium-sw (playwright.config) lo fa girare in Chromium
  test.use({ permissions: ['notifications', 'geolocation'] });
  test.skip(({ browserName }) => browserName !== 'chromium', 'push nel service worker solo in Chromium');
  // Chromium vuole il permesso legato all'origine perché il service worker possa mostrare notifiche
  test.beforeEach(async ({ context, baseURL }) => {
    await context.grantPermissions(['notifications', 'geolocation'], { origin: new URL(baseURL!).origin });
  });

  test('TC-372 [T-24] push simulata: la notifica è mostrata sempre; il clic apre data.url', async ({
    page,
    context,
    baseURL,
  }) => {
    await setNow(SEED_NOW, page);
    await openApp(page, 'Luca Testa');
    const sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    // attesa: il worker esiste prima di essere attivo, e showNotification vuole una registrazione attiva
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    const s4 = shiftId('VIP-A', '2026-11-27');
    const url = new URL(`/turni/${s4}`, baseURL).toString();
    // anche una push senza titolo deve mostrare qualcosa (iOS revoca le push silenziose)
    for (const data of [{ title: 'Turno modificato', body: 'VIP-A, ven 27', url }, { url }]) {
      const shown = await sw.evaluate(async (d) => {
        const before = (await self.registration.getNotifications()).length;
        const ev = new PushEvent('push', { data: JSON.stringify(d) });
        const done: Promise<unknown>[] = [];
        Object.defineProperty(ev, 'waitUntil', { value: (p: Promise<unknown>) => done.push(p) });
        self.dispatchEvent(ev);
        await Promise.all(done);
        return (await self.registration.getNotifications()).length - before;
      }, data);
      expect(shown).toBe(1);
    }
    await sw.evaluate(async () => {
      const [n] = await self.registration.getNotifications();
      const ev = new NotificationEvent('notificationclick', { notification: n! });
      const done: Promise<unknown>[] = [];
      Object.defineProperty(ev, 'waitUntil', { value: (p: Promise<unknown>) => done.push(p) });
      self.dispatchEvent(ev);
      await Promise.all(done);
    });
    // o mette in primo piano la PWA già aperta su quell'indirizzo, o apre una finestra nuova
    await expect.poll(() => context.pages().map((p) => p.url())).toContain(url);
  });
});
