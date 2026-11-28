// TC-260 [T-06] manifest e service worker della PWA (02 Target iPhone; 11 push sulla PWA). Si leggono apps/mobile/app.json e dist/.
import { existsSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { at, read, walk } from './_util';

describe('T-06 PWA', () => {
  test('TC-260 [T-06] app.json: web.output = single', () => {
    const app = JSON.parse(read('apps/mobile/app.json')) as { expo: { web?: { output?: string } } };
    expect(app.expo.web?.output).toBe('single');
  });

  test('TC-260 [T-06] manifest.webmanifest con nome, icone e display standalone', () => {
    const m = JSON.parse(read('apps/mobile/dist/manifest.webmanifest')) as Record<string, unknown>;
    expect(m.name).toBe('Ephorax');
    expect(m.display).toBe('standalone');
    const icons = m.icons as { src: string; sizes: string }[];
    expect(icons.some((i) => i.sizes === '192x192')).toBe(true);
    expect(icons.some((i) => i.sizes === '512x512')).toBe(true);
    for (const i of icons) expect(existsSync(at('apps/mobile/dist', i.src.replace(/^\//, '')))).toBe(true);
  });

  test('TC-260 [T-06] service worker con versione, push con showNotification, notificationclick con focus/openWindow', () => {
    const sw = walk('apps/mobile/dist', (f) => /(^|[\\/])(sw|service-worker)\.js$/.test(f));
    expect(sw).toHaveLength(1);
    const src = read(sw[0]!.slice(at('').length));
    expect(src).toMatch(/VERSION\s*=\s*['"`][^'"`]+['"`]/);
    expect(src).toMatch(/addEventListener\(\s*['"]push['"]/);
    expect(src).toContain('showNotification');
    expect(src).toMatch(/addEventListener\(\s*['"]notificationclick['"]/);
    expect(src).toMatch(/\.focus\(/);
    expect(src).toContain('openWindow');
  });

  test('TC-260 [T-06] index.html collega il manifest e le icone Apple', () => {
    const html = read('apps/mobile/dist/index.html');
    expect(html).toMatch(/<link[^>]+rel=["']manifest["'][^>]+manifest\.webmanifest/);
    expect(html).toMatch(/apple-touch-icon/);
  });
});
