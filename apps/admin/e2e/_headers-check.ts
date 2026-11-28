// Controllo delle intestazioni di 15 e della console senza errori CSP (TC-271, TC-273, TC-279).
import { expect, type Page } from '@playwright/test';

export async function expectSecurityHeaders(url: string): Promise<void> {
  const r = await fetch(url, { method: 'GET', redirect: 'manual' });
  const h = (n: string) => r.headers.get(n) ?? '';
  expect(h('strict-transport-security')).toMatch(/max-age=\d+/);
  expect(h('x-content-type-options')).toBe('nosniff');
  expect(h('referrer-policy')).toBe('strict-origin');
  expect(h('x-frame-options')).toBe('DENY');
  const csp = h('content-security-policy');
  expect(csp).toMatch(/default-src 'self'/);
  expect(csp).toMatch(/connect-src[^;]*supabase/);
  expect(csp).toMatch(/img-src[^;]*https:\/\/tile\.openstreetmap\.org/);
}

/** Apre le pagine e raccoglie gli errori CSP dalla console. */
export async function cspErrors(page: Page, paths: string[]): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && /Content Security Policy|CSP|Refused to/i.test(m.text())) errors.push(m.text());
  });
  for (const p of paths) {
    await page.goto(p);
    await page.waitForLoadState('networkidle');
  }
  return errors;
}

export const MAIN_PAGES = ['/', '/calendario', '/operatori', '/cani', '/ferie', '/ore', '/spese', '/report', '/registro', '/impostazioni'];
