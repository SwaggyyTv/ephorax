// T-33 SOS (08 M-22, M-22b, M-18; R-85…). TC-69 TC-71 TC-412 TC-430 TC-432 TC-435 TC-442
// L'orologio della pagina non si ferma qui: l'anello dei 2 s usa il tempo vero. Si ferma solo quello del database.
import { expect, test } from '@playwright/test';
import { goTab, holdSos, moveTo, openApp, resetDb, secondPhone, setNow, SEED_NOW, sql, t, uid } from './_pwa';

test.beforeEach(async ({ context }) => {
  resetDb();
  await setNow(SEED_NOW);
  await moveTo(context, 'VIP-A', 20);
});

const sosOf = (name: string) => sql<{ id: string; resolved_by: string | null }>(`select id, resolved_by from sos_events where profile_id = '${uid(name)}'`);

test('TC-69 [T-33] SOS rilasciato a 1 s: niente; 2 s: foglio rosso', async ({ page }) => {
  await openApp(page, 'Luca Testa');
  await holdSos(page, 1000);
  await expect(page.getByText(t('SOS inviato a team leader e admin. Resta dove sei se puoi.'))).toHaveCount(0);
  expect(sosOf('Luca Testa')).toHaveLength(0);
  await holdSos(page, 2300);
  const sheet = page.getByRole('dialog');
  await expect(sheet).toContainText(t('SOS inviato a team leader e admin. Resta dove sei se puoi.'));
  await expect(sheet.getByRole('link', { name: t('Chiama 112') }).or(sheet.getByRole('button', { name: t('Chiama 112') })).first()).toBeVisible();
  await expect.poll(() => sosOf('Luca Testa').length).toBe(1);
});

test('TC-71 [T-33] Giulia apre /sos/{id} → Chiudi con motivo e seconda conferma → "Chiuso da"', async ({ page, browser }) => {
  await openApp(page, 'Luca Testa');
  await holdSos(page, 2300);
  await expect.poll(() => sosOf('Luca Testa').length).toBe(1);
  const id = sosOf('Luca Testa')[0]!.id;
  const g = await secondPhone(browser);
  await moveTo(g.ctx, 'VIP-A', 5);
  await openApp(g.page, 'Giulia Bianchi');
  await g.page.goto(`/sos/${id}`);
  await expect(g.page.getByRole('heading', { name: t('SOS di {nome}', { nome: 'Testa L.' }) })).toBeVisible();
  await expect(g.page.getByText(/Inviato alle \d\d:\d\d/)).toBeVisible();
  await expect(g.page.getByText(/Precisione \d+ m/)).toBeVisible();
  await g.page.getByTestId('sos-close').click();
  const c = g.page.getByRole('dialog');
  await expect(c).toContainText(t("Chiudere l'SOS al posto di {nome}? Scrivi il motivo: verrà registrato.", { nome: 'Testa L.' }));
  await expect(c.getByTestId('sos-reason-next')).toBeDisabled();
  await c.getByLabel(t('Motivo')).fill('Luca è con me, tutto a posto');
  await c.getByTestId('sos-reason-next').click();
  await expect(c).toContainText(t("Confermi la chiusura? L'SOS risulterà finito per tutti."));
  await c.getByTestId('sos-resolve-confirm').click();
  await expect(g.page.getByText(/Chiuso da Bianchi G. alle \d\d:\d\d/)).toBeVisible();
  await expect(g.page.getByText('Luca è con me, tutto a posto')).toBeVisible();
  await expect(g.page.getByTestId('sos-close')).toHaveCount(0);
  await g.ctx.close();
});

test('TC-412 [T-33] SOS offline in coda; dopo l\'invio "Il tuo SOS è attivo."; chiuso da Giulia "Chiuso da Giulia Bianchi"; card SOS in Altro', async ({ page, context }) => {
  await openApp(page, 'Luca Testa');
  await goTab(page, 'Altro');
  await expect(page.getByText(t('Avvisa team leader e admin con la tua posizione.'))).toBeVisible();
  await goTab(page, 'Timbra');
  await context.setOffline(true);
  await holdSos(page, 2300);
  await expect(page.getByText(t("SOS in coda: chiama il 112 se è un'emergenza"))).toBeVisible();
  await context.setOffline(false);
  await expect.poll(() => sosOf('Luca Testa').length, { timeout: 30_000 }).toBe(1);
  await expect(page.getByText(t('Il tuo SOS è attivo.'))).toBeVisible({ timeout: 15_000 });
  const { exec } = await import('./_pwa');
  exec(`update sos_events set resolved_by = '${uid('Giulia Bianchi')}', resolved_at = now() where profile_id = '${uid('Luca Testa')}'`);
  await expect(page.getByText(/Chiuso da Bianchi G. alle \d\d:\d\d/)).toBeVisible({ timeout: 20_000 });
});

test('TC-430 [T-33] D-69 S-5: senza rete la card SOS mostra subito "Chiama 112"', async ({ page, context }) => {
  await openApp(page, 'Luca Testa');
  await goTab(page, 'Timbra');
  const call = page.getByRole('button', { name: t('Chiama 112') });
  await expect(page.getByRole('button', { name: t('SOS') })).toBeVisible();
  await expect(call).toHaveCount(0);
  await context.setOffline(true);
  await expect(call).toBeVisible({ timeout: 15_000 });
  await context.setOffline(false);
  await expect(call).toHaveCount(0, { timeout: 15_000 });
});

test('TC-432 [T-33] D-69 S-2: Marco (in servizio) accetta l\'SOS di Luca; Luca vede chi arriva', async ({ page, browser }) => {
  await openApp(page, 'Luca Testa');
  await goTab(page, 'Timbra');
  await holdSos(page, 2300);
  await expect.poll(() => sosOf('Luca Testa').length).toBe(1);
  await page.getByRole('dialog').getByRole('button', { name: t('Chiudi') }).click();
  const id = sosOf('Luca Testa')[0]!.id;
  const m = await secondPhone(browser);
  await moveTo(m.ctx, 'VIP-A', 5);
  await openApp(m.page, 'Marco Polo');
  await m.page.goto(`/sos/${id}`);
  await m.page.getByRole('button', { name: t('Accetta') }).click();
  await expect(m.page.getByText(t("Hai accettato: chi l'ha mandato sa che arrivi."))).toBeVisible();
  await expect(page.getByText(t('{nome} si sta occupando del tuo SOS.', { nome: 'Polo M.' }))).toBeVisible({ timeout: 20_000 });
  await m.ctx.close();
});

test('TC-442 [T-33] D-69 S-8: Luca si sposta di 300 m, Marco vede la posizione aggiornata in M-22b', async ({ page, browser, context }) => {
  await openApp(page, 'Luca Testa');
  await goTab(page, 'Timbra');
  await holdSos(page, 2300);
  await expect.poll(() => sosOf('Luca Testa').length).toBe(1);
  await page.getByRole('dialog').getByRole('button', { name: t('Chiudi') }).click();
  await expect(page.getByText(t('Chi ti aiuta vede dove sei.'))).toBeVisible({ timeout: 15_000 });
  const id = sosOf('Luca Testa')[0]!.id;
  const m = await secondPhone(browser);
  await moveTo(m.ctx, 'VIP-A', 5);
  await openApp(m.page, 'Marco Polo');
  await m.page.goto(`/sos/${id}`);
  await expect(m.page.getByRole('heading', { name: t('SOS di {nome}', { nome: 'Testa L.' }) })).toBeVisible();
  const vip = sql<{ lat: number }>(`select lat from projects where code_name = 'VIP-A'`)[0]!.lat;
  await moveTo(context, 'VIP-A', 320);
  // entro 30 s (D-72) la posizione nel database è quella nuova, con position_at
  await expect
    .poll(() => sql<{ lat: number; at: string | null }>(`select lat, position_at as at from sos_events where id = '${id}'`)[0], { timeout: 40_000 })
    .toMatchObject({ lat: expect.closeTo(vip + 320 / 111_320, 5) as unknown as number, at: expect.any(String) as unknown as string });
  // D-72: "Ultima posizione aggiornata {n} secondi fa" (l'orologio della pagina non è quello fermo del DB: si guarda il testo)
  await expect(m.page.getByText(/Ultima posizione aggiornata \d+ (secondo|secondi|minuto|minuti) fa/)).toBeVisible({ timeout: 20_000 });
  await m.ctx.close();
});

test('TC-435 [T-33] D-69 S-6: Luca chiude il proprio SOS dalla card', async ({ page }) => {
  await openApp(page, 'Luca Testa');
  await goTab(page, 'Timbra');
  await holdSos(page, 2300);
  await expect.poll(() => sosOf('Luca Testa').length).toBe(1);
  await page.getByRole('dialog').getByRole('button', { name: t('Chiudi') }).click();
  await expect(page.getByText(t('Il tuo SOS è attivo.'))).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: t("Chiudi l'SOS") }).click();
  await page.getByTestId('sos-close').click();
  const c = page.getByRole('dialog');
  await expect(c).toContainText(t("Chiudere il tuo SOS? Chi l'ha ricevuto viene avvisato che è finito."));
  await c.getByTestId('sos-resolve-confirm').click();
  await expect.poll(() => sosOf('Luca Testa')[0]!.resolved_by).toBe(uid('Luca Testa'));
  await expect(page.getByTestId('sos-close')).toHaveCount(0);
});
