// TC-414 [T-34] tema scuro su tutte le schede (13 Prima del rilascio; 10 Colori): colori dai token scuri, nessun bianco fisso.
import { expect, test, type Page } from '@playwright/test';
import { goTab, openApp, resetDb, setNow, SEED_NOW } from './_pwa';

test.beforeAll(() => resetDb());
test.use({ colorScheme: 'dark' });

/** Elementi visibili con sfondo bianco pieno (#FFFFFF): nel tema scuro non ce ne devono essere. */
async function whites(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('body *')]
      .filter((el) => (el as HTMLElement).offsetParent !== null && getComputedStyle(el).backgroundColor === 'rgb(255, 255, 255)')
      .map((el) => `${el.tagName.toLowerCase()} ${(el.textContent ?? '').trim().slice(0, 30)}`),
  );
}

const ROLES: { who: string; mfa?: boolean; tabs: string[] }[] = [
  { who: 'Luca Testa', tabs: ['Turni', 'Timbra', 'Spese', 'Chat', 'Altro'] },
  { who: 'Giulia Bianchi', tabs: ['Servizio'] },
  { who: 'Massimiliano', mfa: true, tabs: ['Pianifica', 'Approva', 'Ore'] },
];

for (const r of ROLES) {
  test(`TC-414 [T-34] ${r.who}: ogni scheda nel tema scuro`, async ({ page }) => {
    await setNow(SEED_NOW, page);
    await openApp(page, r.who, { mfa: r.mfa });
    for (const tab of r.tabs) {
      await goTab(page, tab);
      await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
      expect(await whites(page), tab).toEqual([]);
    }
  });
}
