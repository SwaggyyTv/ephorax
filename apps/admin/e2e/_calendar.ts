// Aiuti per Calendario ed editor del pannello (09 A-02, A-04; 08 M-24).
import { expect, type Page } from '@playwright/test';
import { t } from '../../../e2e-support';

/** Compila l'editor aperto: progetto, giorno, orari, persone (nome o "Nome/Cane"). */
export async function fillEditor(
  page: Page,
  f: { project: string; day: string; start: string; end: string; people: string[]; k9?: boolean },
): Promise<void> {
  const ed = page.getByRole('region', { name: t('Nuovo turno') }).or(page.getByRole('region', { name: t('Modifica turno') }));
  await ed.getByLabel(t('Progetto')).selectOption({ label: f.project });
  await ed.getByLabel(t('Giorno')).fill(f.day);
  await ed.getByLabel(t('Inizio')).fill(f.start);
  await ed.getByLabel(t('Fine')).fill(f.end);
  if (f.k9) await ed.getByLabel(t('Richiede un binomio K9')).check();
  for (const p of f.people) {
    const [name, dog] = p.split('/');
    const row = ed.getByRole('group', { name: name! });
    await row.getByRole('checkbox').check();
    if (dog) await row.getByLabel(t('Cane')).selectOption({ label: dog });
  }
}

export const editor = (page: Page) => page.getByRole('region', { name: t('Nuovo turno') }).or(page.getByRole('region', { name: t('Modifica turno') }));

export async function openCalendar(page: Page, view: 'Per operatore' | 'Settimana'): Promise<void> {
  await page.goto('/calendario');
  await page.getByRole('radio', { name: t(view) }).or(page.getByRole('button', { name: t(view) })).first().click();
  await expect(page.getByRole('heading', { name: t('Calendario') })).toBeVisible();
}
