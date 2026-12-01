// Copia per la funzione `push` (Deno) di packages/shared/src/domain/notify.ts con i testi di it.json → notifications.
// Le Edge Functions non importano file fuori da supabase/functions. Il test t24-push-sync controlla che la copia sia aggiornata.
// Uso: node scripts/gen-push-content.mjs (oppure --check: esce con 1 se la copia è vecchia). T-24.
import { readFileSync, writeFileSync } from 'node:fs';

export function render() {
  const src = readFileSync('packages/shared/src/domain/notify.ts', 'utf8');
  const texts = JSON.parse(readFileSync('packages/shared/i18n/it.json', 'utf8')).notifications;
  return (
    '// GENERATO da scripts/gen-push-content.mjs: non modificare a mano (fonte: packages/shared/src/domain/notify.ts, it.json).\n' +
    src +
    `\nexport const TEXTS: NotificationTexts = ${JSON.stringify(texts, null, 2)};\n`
  );
}

const OUT = 'supabase/functions/_shared/notify.gen.ts';
if (process.argv[1]?.endsWith('gen-push-content.mjs')) {
  const next = render();
  let cur = '';
  try {
    cur = readFileSync(OUT, 'utf8');
  } catch {
    /* manca */
  }
  if (process.argv.includes('--check')) {
    if (cur !== next) {
      console.error(`${OUT} non è aggiornato: node scripts/gen-push-content.mjs`);
      process.exit(1);
    }
  } else writeFileSync(OUT, next);
}
