// T-05: token come in docs/10 (colori chiaro e scuro, colori progetto, spazi) e tokens.css con le stesse variabili.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { colors, projectColors, spacing } from '../index';

const doc = readFileSync(resolve(__dirname, '../../../../docs/10-design-system.md'), 'utf8');
const colorPart = doc.slice(doc.indexOf('## Colori'), doc.indexOf('Colori progetto'));
const rows: [string, string, string][] = [];
for (const m of colorPart.matchAll(/^\| (`[^|]+`) \| ([^|]+) \| ([^|]+) \|/gm)) {
  const names = [...m[1]!.matchAll(/`([a-z0-9-]+)`/g)].map((x) => x[1]!);
  const light = [...m[2]!.matchAll(/`([^`]+)`/g)].map((x) => x[1]!);
  const dark = [...m[3]!.matchAll(/`([^`]+)`/g)].map((x) => x[1]!);
  names.forEach((n, i) => rows.push([n, light[i]!, dark[i]!]));
}
const projPart = doc.slice(doc.indexOf('Colori progetto'), doc.indexOf('## Tipografia'));
const projRows = [...projPart.matchAll(/^\| (blue|purple|pink|sand|sage) \| `([^`]+)` \| `([^`]+)` \| `([^`]+)` \|/gm)];

describe('T-05 token', () => {
  test('TC-252 [T-05] colori chiaro e scuro uguali a docs/10', () => {
    expect(rows.length).toBeGreaterThanOrEqual(16);
    for (const [n, l, d] of rows) {
      expect(colors.light[n], `light.${n}`).toBe(l);
      expect(colors.dark[n], `dark.${n}`).toBe(d);
    }
  });

  test('TC-252 [T-05] colori progetto', () => {
    expect(projRows).toHaveLength(5);
    for (const m of projRows) expect(projectColors[m[1]!]).toEqual({ bg: m[2], text: m[3], solid: m[4] });
  });

  test('TC-252 [T-05] scala degli spazi', () => {
    expect(spacing).toEqual([4, 8, 12, 16, 20, 24, 32, 48]);
  });

  test('TC-252 [T-05] tokens.css con le stesse variabili, chiaro e scuro', () => {
    const f = resolve(__dirname, '../../tokens.css');
    expect(existsSync(f)).toBe(true);
    const css = readFileSync(f, 'utf8');
    for (const [n, l] of rows) expect(css, n).toContain(`--${n}: ${l}`);
    expect(css).toContain('prefers-color-scheme: dark');
    for (const [n, , d] of rows) expect(css, n).toContain(`--${n}: ${d}`);
  });
});
