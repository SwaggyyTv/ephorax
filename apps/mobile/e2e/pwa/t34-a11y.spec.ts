// TC-413 [T-34] accessibilità automatica (10 Accessibilità, Tocco minimo; 13 Prima del rilascio):
// axe-core senza violazioni gravi, pulsanti con etichetta e almeno 44×44, testo al 200% senza tagli.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { goTab, moveTo, openApp, resetDb, setNow, SEED_NOW, t } from './_pwa';

test.beforeAll(() => resetDb());

const SCREENS: { who: string; open: (p: Page) => Promise<void> }[] = [
  { who: 'Marco Polo', open: (p) => goTab(p, 'Timbra') },
  { who: 'Giulia Bianchi', open: (p) => goTab(p, 'Servizio') },
  {
    who: 'Luca Testa',
    open: async (p) => {
      await goTab(p, 'Spese');
      await p.getByRole('button', { name: t('Aggiungi spesa') }).click();
    },
  },
];

async function buttonsOk(page: Page) {
  const bad = await page.evaluate(() =>
    [...document.querySelectorAll('button, [role="button"], a[href], [role="tab"]')]
      .filter((el) => (el as HTMLElement).offsetParent !== null)
      .map((el) => {
        const r = el.getBoundingClientRect();
        const name = (el.getAttribute('aria-label') ?? (el as HTMLElement).innerText ?? '').trim();
        return { name, w: r.width, h: r.height };
      })
      .filter((b) => !b.name || b.w < 44 || b.h < 44),
  );
  expect(bad).toEqual([]);
}

async function noClippedText(page: Page) {
  const clipped = await page.evaluate(() =>
    [...document.querySelectorAll('body *')]
      .filter((el) => el.children.length === 0 && (el.textContent ?? '').trim().length > 0)
      .filter((el) => {
        const s = getComputedStyle(el);
        const h = el as HTMLElement;
        return s.overflow !== 'visible' && (h.scrollWidth > h.clientWidth + 1 || h.scrollHeight > h.clientHeight + 1) && s.textOverflow !== 'ellipsis';
      })
      .map((el) => (el.textContent ?? '').trim().slice(0, 40)),
  );
  expect(clipped).toEqual([]);
}

for (const s of SCREENS) {
  test(`TC-413 [T-34] ${s.who}: axe, etichette e 44×44, testo al 200%`, async ({ page, context }) => {
    await setNow(SEED_NOW, page);
    await moveTo(context, 'VIP-A', 10);
    await openApp(page, s.who);
    await s.open(page);
    const res = await new AxeBuilder({ page }).analyze();
    expect(res.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious').map((v) => v.id)).toEqual([]);
    await buttonsOk(page);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
      document.documentElement.style.setProperty('-webkit-text-size-adjust', '200%');
    });
    await noClippedText(page);
  });
}
