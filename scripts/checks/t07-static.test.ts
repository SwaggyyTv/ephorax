// T-07: pannello e PWA come siti statici su Cloudflare Workers (TC-268, TC-269, TC-270; 02, D-24, D-26; 15 intestazioni).
import { existsSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { at, parseHeaders, read, readJsonc, walk } from './_util';

describe('T-07 pannello senza codice server', () => {
  test("TC-268 [T-07] next.config: output 'export' e images.unoptimized", () => {
    const f = ['next.config.ts', 'next.config.mjs', 'next.config.js'].map((n) => 'apps/admin/' + n).find((p) => existsSync(at(p)));
    expect(f, 'manca apps/admin/next.config').toBeDefined();
    const src = read(f!);
    expect(src).toMatch(/output\s*:\s*['"]export['"]/);
    expect(src).toMatch(/images\s*:\s*\{[^}]*unoptimized\s*:\s*true/);
  });

  test('TC-268 [T-07] nessun middleware, route handler, server action o segmento [param]', () => {
    const files = walk('apps/admin/src', (f) => /\.(tsx?|jsx?)$/.test(f) && !/__tests__/.test(f));
    expect(files.length).toBeGreaterThan(0);
    const rel = files.map((f) => f.slice(at('').length).replace(/\\/g, '/'));
    expect(rel.filter((f) => /\/middleware\.(t|j)sx?$/.test(f))).toEqual([]);
    expect(rel.filter((f) => /\/route\.(t|j)sx?$/.test(f))).toEqual([]);
    expect(rel.filter((f) => /\[[^\]]+\]/.test(f))).toEqual([]);
    expect(rel.filter((f) => /^\s*['"]use server['"]/m.test(read(f)))).toEqual([]);
    expect(existsSync(at('apps/admin/middleware.ts'))).toBe(false);
  });
});

type Wrangler = {
  name: string;
  workers_dev?: boolean;
  main?: string;
  assets?: { directory: string; not_found_handling?: string };
  env?: Record<string, { name: string; workers_dev?: boolean }>;
};

describe('T-07 wrangler (D-24)', () => {
  for (const [dir, name, dist] of [
    ['apps/admin', 'ephorax-admin', 'out'],
    ['apps/mobile', 'ephorax-app', 'dist'],
  ] as const) {
    test(`TC-269 [T-07] ${dir}/wrangler.jsonc: ${name}, staging ${name}-staging, solo assets, workers_dev`, () => {
      const w = readJsonc(dir, 'wrangler.jsonc') as unknown as Wrangler;
      expect(w.name).toBe(name);
      expect(w.workers_dev).toBe(true);
      expect(w.main).toBeUndefined();
      expect(w.assets?.directory.replace(/^\.\//, '').replace(/\/$/, '')).toBe(dist);
      expect(w.env?.staging?.name).toBe(`${name}-staging`);
      expect(w.env?.staging?.workers_dev ?? w.workers_dev).toBe(true);
    });
  }

  test('TC-269 [T-07] PWA con not_found_handling = single-page-application', () => {
    const w = readJsonc('apps/mobile', 'wrangler.jsonc') as unknown as Wrangler;
    expect(w.assets?.not_found_handling).toBe('single-page-application');
  });
});

describe('T-07 _headers (15)', () => {
  const common = (h: Record<string, string>) => {
    expect(h['strict-transport-security']).toMatch(/max-age=\d+/);
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['referrer-policy']).toBe('strict-origin');
    const csp = h['content-security-policy'] ?? '';
    expect(csp).toMatch(/default-src 'self'/);
    expect(csp).toMatch(/connect-src[^;]*https:\/\/[^\s;]*supabase\.co/);
    expect(csp).toMatch(/connect-src[^;]*wss:\/\/[^\s;]*supabase\.co/);
    expect(csp).toMatch(/img-src[^;]*blob:/);
    expect(csp).toMatch(/img-src[^;]*data:/);
    return csp;
  };

  test('TC-270 [T-07] pannello: intestazioni comuni, X-Frame-Options DENY, tile OSM, script-src self unsafe-inline', () => {
    const h = parseHeaders(read('apps/admin/public/_headers'));
    const csp = common(h);
    expect(h['x-frame-options']).toBe('DENY');
    expect(csp).toMatch(/img-src[^;]*https:\/\/tile\.openstreetmap\.org/);
    expect(csp).toMatch(/script-src 'self' 'unsafe-inline'(;|$)/);
  });

  test("TC-270 [T-07] PWA: intestazioni comuni, script-src 'self' senza unsafe-inline", () => {
    const h = parseHeaders(read('apps/mobile/public/_headers'));
    const csp = common(h);
    expect(csp).toMatch(/script-src 'self'(;|$)/);
    expect(csp).not.toContain('unsafe-inline');
  });
});
