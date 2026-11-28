// T-06 schede per ruolo e tema (08 Navigazione, Avvio; R-20, R-27; 10 Tema). TC-70 TC-255 TC-256 TC-263
import { expect, test } from '@playwright/test';
import { openApp, resetDb, selectedTab, setNow, SEED_NOW, switchSection, expectTabs, TID } from './_pwa';

test.beforeAll(() => resetDb());
test.beforeEach(async ({ page }) => setNow(SEED_NOW, page));

test('TC-255 [T-06] Luca: Turni · Timbra · Spese · Chat · Altro, si apre Turni', async ({ page }) => {
  // Luca ha la timbratura aperta su s3 nel seed: la si chiude prima per avere "nessuna timbratura aperta"
  const { exec, uid } = await import('./_pwa');
  exec(`update time_entries set clock_out_at = clock_in_at + interval '1 minute' where profile_id = '${uid('Luca Testa')}' and clock_out_at is null`);
  await openApp(page, 'Luca Testa');
  await expectTabs(page, ['Turni', 'Timbra', 'Spese', 'Chat', 'Altro']);
  await expect.poll(() => selectedTab(page)).toBe('Turni');
});

test('TC-256 [T-06] Giulia TL di s3 aperto: Turni · Servizio · Timbra · Chat · Altro; si apre Timbra', async ({ page }) => {
  await openApp(page, 'Giulia Bianchi');
  await expectTabs(page, ['Turni', 'Servizio', 'Timbra', 'Chat', 'Altro']);
  await expect.poll(() => selectedTab(page)).toBe('Timbra');
});

test('TC-70 [T-06] admin in sezione operatore → schede da operatore', async ({ page }) => {
  await openApp(page, 'Massimiliano', { mfa: true });
  await expectTabs(page, ['Pianifica', 'Approva', 'Ore', 'Chat', 'Altro']);
  await switchSection(page, 'Operatore');
  await expectTabs(page, ['Turni', 'Timbra', 'Spese', 'Chat', 'Altro']);
});

test('TC-263 [T-06] tema scuro dal sistema: sfondo #000000, testo #F5F5F7', async ({ browser }) => {
  const ctx = await browser.newContext({ ...test.info().project.use, colorScheme: 'dark' });
  const page = await ctx.newPage();
  await setNow(SEED_NOW, page);
  await openApp(page, 'Luca Testa');
  const screen = page.getByTestId(TID.tabBar).locator('xpath=ancestor::body');
  await expect(screen).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  await expect(page.getByRole('heading', { level: 1 }).first()).toHaveCSS('color', 'rgb(245, 245, 247)');
  await ctx.close();
});
