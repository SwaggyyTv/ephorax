// TC-400 [T-31b] banner dello spazio nel pannello (R-79; 09 Struttura comune): testo con i giorni, Vai agli archivi,
// la X lo chiude fino alla prossima apertura; caso database. La parte dell'app è in apps/mobile/e2e/pwa/t31b-banner.spec.ts.
import { expect, test } from '@playwright/test';
import { exec, login, resetDb, setNow, SEED_NOW, t, TID } from '../../../e2e-support';

/** storage_usage con 3 mesi di misure e crescita veloce: warn per l'autonomia (TC-109). */
function lowStorage(dbFull = false) {
  exec(`delete from storage_usage`);
  exec(`insert into storage_usage (day, receipts_mb, archives_mb, db_mb)
        select date '2026-11-26' - g, ${dbFull ? 100 : 700} - 200 * g / 30.0, 0, ${dbFull ? 450 : 50} from generate_series(0, 91) g`);
}

test.beforeEach(() => resetDb());

test('TC-400 [T-31b] banner "Spazio scontrini: circa {n} giorni rimasti…", Vai agli archivi, X, ricompare', async ({ page }) => {
  lowStorage();
  await setNow(SEED_NOW, page);
  await login(page, 'Massimiliano', { mfa: true });
  const b = page.getByTestId(TID.storageBanner);
  await expect(b).toBeVisible();
  await expect(b).toContainText(/Spazio scontrini: circa \d+ giorni rimasti\. Scarica gli archivi delle note approvate e libera lo spazio\./);
  await b.getByRole('link', { name: t('Vai agli archivi') }).click();
  await expect(page).toHaveURL(/\/spese.*tab=archivio/);
  await page.getByTestId(TID.storageBanner).getByRole('button', { name: t('Chiudi') }).click();
  await expect(page.getByTestId(TID.storageBanner)).toHaveCount(0);
  await page.goto('/ore');
  await expect(page.getByTestId(TID.storageBanner)).toHaveCount(0); // chiuso per la sessione
  const fresh = await page.context().browser()!.newPage({ baseURL: test.info().project.use.baseURL });
  await setNow(SEED_NOW, fresh);
  await login(fresh, 'Massimiliano', { mfa: true });
  await expect(fresh.getByTestId(TID.storageBanner)).toBeVisible(); // nuova apertura
  await fresh.close();
});

test('TC-400 [T-31b] caso database: "Database quasi pieno: valuta il passaggio a Supabase Pro"', async ({ page }) => {
  lowStorage(true);
  await setNow(SEED_NOW, page);
  await login(page, 'Massimiliano', { mfa: true });
  await expect(page.getByTestId(TID.storageBanner)).toContainText(t('Database quasi pieno: valuta il passaggio a Supabase Pro'));
});
