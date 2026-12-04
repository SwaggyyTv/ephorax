// TC-295 [T-12] tipi, certificazioni, parametri (09 A-13; D-13 label_en = label_it; R-90 settings.updated).
import { expect, test } from '@playwright/test';
import { login, resetDb, setNow, SEED_NOW, sql, t } from '../../../e2e-support';

test.beforeAll(() => resetDb());
test.beforeEach(async ({ page }) => {
  await setNow(SEED_NOW, page);
  await login(page, 'Massimiliano', { mfa: true });
});

test('TC-295 [T-12] requisiti di un tipo di progetto salvati', async ({ page }) => {
  await page.goto('/impostazioni?tab=tipi');
  const row = page.getByRole('row', { name: /training/i });
  await row.getByLabel(t('Patente')).check();
  await expect(page.getByText(t('Salvato'))).toBeVisible();
  expect(sql(`select 1 from project_type_requirements where project_type = 'training' and cert_code = 'driving_license'`)).toHaveLength(1);
});

test('TC-295 [T-12] nuova certificazione: label_en = label_it', async ({ page }) => {
  await page.goto('/impostazioni?tab=certificazioni');
  await page.getByRole('button', { name: /nuova/i }).click();
  const m = page.getByRole('dialog');
  await m.getByLabel(t('Codice')).fill('primo_soccorso');
  await m.getByLabel(/etichetta/i).fill('Primo soccorso');
  await m.getByLabel(/ha scadenza/i).check();
  await m.getByRole('button', { name: t('Salva') }).click();
  await expect(page.getByRole('row', { name: /Primo soccorso/ })).toBeVisible();
  expect(sql<{ label_it: string; label_en: string }>(`select label_it, label_en from certification_types where code = 'primo_soccorso'`)[0]).toEqual({
    label_it: 'Primo soccorso',
    label_en: 'Primo soccorso',
  });
});

test('TC-295 [T-12] parametro riposo minimo: registro "Parametro rest_min_minutes: 660 → 600"', async ({ page }) => {
  await page.goto('/impostazioni?tab=parametri');
  const f = page.getByRole('spinbutton', { name: /rest_min_minutes|riposo/i });
  await f.fill('600');
  await f.blur();
  await expect(page.getByText(t('Salvato'))).toBeVisible();
  await page.goto('/registro');
  await expect(page.getByText('Parametro rest_min_minutes: 660 → 600 (Massimiliano)')).toBeVisible();
});

test('TC-428 [T-12] D-59 giorno del riepilogo delle scadenze: lunedì di default, si cambia e si salva', async ({ page }) => {
  await page.goto('/impostazioni?tab=parametri');
  const day = page.getByLabel(t('Giorno del riepilogo delle scadenze'));
  await expect(day).toHaveValue('1');
  await day.selectOption({ label: t('Mercoledì') });
  await expect(page.getByText(t('Salvato'))).toBeVisible();
  await expect.poll(() => sql<{ v: string }>(`select value::text v from settings where key = 'cert_summary_weekday'`)[0]!.v).toBe('3');
});
