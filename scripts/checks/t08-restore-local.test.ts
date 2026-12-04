// TC-437 [T-08] D-70: prova di ripristino mensile sul PC di Andrea (scripts/restore-local). Controlli sugli script:
// chiavi solo con DPAPI e mai in chiaro sul disco dopo la prova, attività mensile, stessa prova di ripristino della CI.
import { describe, expect, test } from 'vitest';
import { read } from './_util';

const inst = () => read('scripts/restore-local/installa.ps1');
const run = () => read('scripts/restore-local/ripristino-mensile.ps1');

describe('T-08 prova di ripristino locale (D-70)', () => {
  test('TC-437 [T-08] chiave age e token protetti con DPAPI (ConvertFrom-SecureString senza chiave)', () => {
    const s = inst();
    expect(s).toMatch(/age\.key\.dpapi/);
    expect(s).toMatch(/cf-token\.dpapi/);
    const saves = s.split('\n').filter((l) => /ConvertFrom-SecureString/.test(l));
    expect(saves.length).toBeGreaterThanOrEqual(2);
    expect(saves.every((l) => !/-Key\b|-SecureKey\b/.test(l))).toBe(true); // senza chiave = DPAPI dell'utente
    expect(s).toMatch(/Read-Host -AsSecureString/); // il token non si vede e non passa da un argomento
  });

  test('TC-437 [T-08] attività pianificata mensile, solo con l\'utente collegato', () => {
    const s = inst();
    expect(s).toMatch(/schtasks\.exe \/Create[^\n]*\/SC MONTHLY/);
    expect(s).toMatch(/\/IT\b/);
  });

  test('TC-437 [T-08] backup mensile da R2, decifrato con age, ripristinato con restore-check.sh', () => {
    const s = run();
    expect(s).toMatch(/db\/\$Cartella\/\$Giorno/);
    expect(s).toContain("'monthly'");
    expect(s).toMatch(/'age' @\('-d', '-i'/);
    expect(s).toContain('scripts/backup/restore-check.sh');
    expect(s).toContain('supabase/scripts/restore-storage.ts');
  });

  test('TC-437 [T-08] niente in chiaro resta: cartella temporanea cancellata nel finally; report con l\'esito', () => {
    const s = run();
    const fin = s.slice(s.indexOf('} finally {'));
    expect(fin).toMatch(/Remove-Item -Recurse -Force \$tmp/);
    expect(fin).toMatch(/Remove-Item Env:CLOUDFLARE_API_TOKEN/);
    expect(fin).toMatch(/Set-Content -Path \$report/);
    expect(s).toMatch(/ESITO: ripristino riuscito/);
    expect(s).toMatch(/ESITO: ripristino NON riuscito/);
  });

  test('TC-437 [T-08] nessun segreto negli script', () => {
    for (const s of [inst(), run()]) {
      expect(s).not.toMatch(/AGE-SECRET-KEY-[0-9A-Z]{20,}/);
      expect(s).not.toMatch(/[A-Za-z0-9_-]{40,}/);
    }
  });
});
