// T-17 (12, 02 Target iPhone): dopo `expo export` scrive in dist/sw.js l'elenco dei file dell'app, così il service
// worker li salva tutti all'installazione (le schede sono file separati caricati al primo uso: senza, offline non si
// aprirebbero). L'elenco cambia a ogni build, quindi cambia sw.js e la PWA si aggiorna al riavvio (02 Rilascio).
// Uso: node scripts/sw-assets.mjs <cartella dist>
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const dist = process.argv[2] ?? 'dist';
const out = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else out.push('/' + relative(dist, p).split(sep).join('/'));
  }
}
walk(join(dist, '_expo'));
for (const f of ['tokens.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png']) {
  try {
    statSync(join(dist, f));
    out.push('/' + f);
  } catch {
    // file assente in questa build
  }
}
const sw = join(dist, 'sw.js');
const src = readFileSync(sw, 'utf8');
if (!src.includes('const ASSETS = [];')) throw new Error('sw.js senza il segnaposto "const ASSETS = [];"');
writeFileSync(sw, src.replace('const ASSETS = [];', `const ASSETS = ${JSON.stringify(out.sort())};`));
console.log(`sw.js: ${out.length} file da salvare per l'offline`);
