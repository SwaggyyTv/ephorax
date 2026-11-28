// T-01: la config ESLint condivisa vieta dangerouslySetInnerHTML (15 Dati) e i colori scritti a mano (10, CLAUDE.md).
import { resolve } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, test } from 'vitest';

const ROOT = resolve(__dirname, '../..');

describe('T-01 ESLint', () => {
  test('TC-254 [T-01] dangerouslySetInnerHTML e colore #ff0000 in un componente → due errori', async () => {
    const eslint = new ESLint({ cwd: ROOT });
    const code = [
      'export function Bad() {',
      "  const style = { color: '#ff0000' };",
      "  return <div style={style} dangerouslySetInnerHTML={{ __html: 'x' }} />;",
      '}',
      '',
    ].join('\n');
    const [res] = await eslint.lintText(code, { filePath: resolve(ROOT, 'apps/mobile/src/components/Bad.tsx') });
    const msgs = res!.messages.filter((m) => m.ruleId === 'no-restricted-syntax');
    expect(msgs).toHaveLength(2);
    expect(msgs.map((m) => m.message).join(' ')).toMatch(/dangerouslySetInnerHTML/);
    expect(msgs.map((m) => m.message).join(' ')).toMatch(/token/);
  });

  test('TC-254 [T-01] nei token i colori sono ammessi', async () => {
    const eslint = new ESLint({ cwd: ROOT });
    const [res] = await eslint.lintText("export const bg = '#F5F5F7';\n", {
      filePath: resolve(ROOT, 'packages/tokens/src/x.ts'),
    });
    expect(res!.messages.filter((m) => m.ruleId === 'no-restricted-syntax')).toHaveLength(0);
  });
});
