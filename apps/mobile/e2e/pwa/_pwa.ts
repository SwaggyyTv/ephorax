// Aiuti dei test della PWA (WebKit, viewport iPhone).
import { expect, type BrowserContext, type Page } from '@playwright/test';
import { login, t, TID } from '../../../../e2e-support';

export * from '../../../../e2e-support';
export { STORAGE_KEYS } from '../../../../packages/shared/src/storage-keys';

/** Come se la PWA fosse aperta dall'icona della Home (navigator.standalone, display-mode standalone): niente M-00. */
export async function installed(ctx: BrowserContext): Promise<void> {
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, 'standalone', { get: () => true });
    const mm = window.matchMedia.bind(window);
    window.matchMedia = (q: string) =>
      /display-mode:\s*standalone/.test(q) ? ({ ...mm(q), matches: true, media: q } as MediaQueryList) : mm(q);
  });
}

/** Apre l'app installata e fa il login (con il codice se `mfa`, cioè sezione admin). */
export async function openApp(page: Page, name: string, opts: { mfa?: boolean } = {}): Promise<void> {
  await installed(page.context());
  await login(page, name, { mfa: opts.mfa, path: '/' });
  await expect(page.getByTestId(TID.tabBar).or(page.getByRole('button', { name: t('Esci') })).first()).toBeVisible();
}

export const tabBar = (page: Page) => page.getByTestId(TID.tabBar);
/** Etichette delle schede nell'ordine. */
export async function tabNames(page: Page): Promise<string[]> {
  return (await tabBar(page).getByRole('tab').allTextContents()).map((s) => s.trim().replace(/\d+$/, '').trim());
}
/** Attende che la barra mostri proprio queste schede, in ordine. */
export async function expectTabs(page: Page, names: string[]): Promise<void> {
  await expect.poll(() => tabNames(page), { timeout: 15_000 }).toEqual(names.map((n) => t(n)));
}
export async function selectedTab(page: Page): Promise<string> {
  return ((await tabBar(page).getByRole('tab', { selected: true }).textContent()) ?? '').trim().replace(/\d+$/, '').trim();
}
export async function goTab(page: Page, name: string): Promise<void> {
  await tabBar(page).getByRole('tab', { name: new RegExp(`^${t(name)}`) }).click();
}
/** Altro → Sezione → Admin / Operatore (M-29). */
export async function switchSection(page: Page, to: 'Admin' | 'Operatore'): Promise<void> {
  await goTab(page, 'Altro');
  await page.getByRole('radio', { name: t(to) }).or(page.getByRole('button', { name: t(to) })).first().click();
}

/** Chiude le timbrature aperte e il servizio di s3 del seed (come tt.close_open_s3 dei test SQL). */
export async function closeS3(): Promise<void> {
  const { exec, shiftId } = await import('../../../../e2e-support');
  const s3 = shiftId('VIP-A', '2026-11-26');
  exec(`update breaks set ended_at = '2026-11-26 18:00+00' where ended_at is null and shift_id = '${s3}'`);
  exec(`update time_entries set clock_out_at = '2026-11-26 18:30+00', closed_by = 'team_leader' where clock_out_at is null and shift_id = '${s3}'`);
  exec(`update shifts set service_status = 'closed', service_closed_at = '2026-11-26 18:30+00' where id = '${s3}'`);
}

/** Secondo telefono con la stessa configurazione del progetto (WebKit iPhone), già installato. */
export async function secondPhone(browser: import('@playwright/test').Browser) {
  const { test } = await import('@playwright/test');
  const ctx = await browser.newContext({ ...test.info().project.use });
  await installed(ctx);
  return { ctx, page: await ctx.newPage() };
}

/** Una foto JPEG vera (scontrino finto 1200×1600) disegnata con il canvas della pagina. */
export async function receiptJpeg(page: Page): Promise<{ name: string; mimeType: string; buffer: Buffer }> {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 1200;
    c.height = 1600;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 1200, 1600);
    g.fillStyle = '#000';
    g.font = '64px sans-serif';
    g.fillText('SCONTRINO 12,00', 100, 200);
    return c.toDataURL('image/jpeg', 0.9).split(',')[1]!;
  });
  return { name: 'scontrino.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') };
}

/** Notifica per la persona, come la scrive il database (kind e payload di 11). */
export async function notify(name: string, kind: string, payload: Record<string, unknown>, at = '2026-11-26 06:00+00'): Promise<void> {
  const { exec, uid } = await import('../../../../e2e-support');
  exec(`insert into notifications (profile_id, kind, payload, created_at) values ('${uid(name)}', '${kind}', '${JSON.stringify(payload).replace(/'/g, "''")}', '${at}')`);
}

/** Tiene premuto il pulsante SOS per `ms` millisecondi (M-22). */
export async function holdSos(page: Page, ms: number): Promise<void> {
  const { TID } = await import('../../../../e2e-support');
  const b = page.getByTestId(TID.sosButton);
  // la card SOS può stare sotto la piega dello schermo. Appena aperta Timbra si ridisegna (card del turno, promemoria):
  // il pulsante può staccarsi dal DOM durante lo scorrimento, quindi si riprova e si misura solo a schermata ferma.
  let box: { x: number; y: number; width: number; height: number } | null = null;
  for (let i = 0; i < 10 && !box; i++) {
    try {
      await b.scrollIntoViewIfNeeded({ timeout: 2000 });
      const a = await b.boundingBox();
      await page.waitForTimeout(250);
      const c = await b.boundingBox();
      if (a && c && a.y === c.y) box = c;
    } catch {
      await page.waitForTimeout(250);
    }
  }
  if (!box) throw new Error('pulsante SOS non raggiungibile');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
}
