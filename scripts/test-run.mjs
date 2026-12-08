// Esecuzione dei test per ticket (PROMPT, Parte B punto 4).
//   node scripts/test-gate.mjs [--layer X]  → ticket fatti + in corso (sviluppo/ticket-fatti.json), senza i test con accesso mancante
//   node scripts/test-all.mjs  [--layer X]  → tutto
// Strati: unit, build, db, integ, edge, e2e-admin, pwa, maestro. Senza --layer: tutti quelli eseguibili qui.
// Selezione per file (prefisso tNN- del ticket), mai con .skip.
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { tests, tickets } from '../sviluppo/catalogo-test.mjs';
import { maestroEnv } from './e2e-control.mjs';

const WAIT_CTL = `(async () => { for (let i = 0; i < 60; i++) { try { const r = await fetch('http://127.0.0.1:8788/place?project=VIP-A'); if (r.ok) return; } catch {} await new Promise((r) => setTimeout(r, 1000)); } console.error('server di controllo e2e non risponde'); process.exit(1); })()`;

export const LAYER_OF = (tipo, file) => {
  if (file.startsWith('supabase/tests/')) return 'db';
  if (file.startsWith('supabase/tests-integ/')) return 'integ';
  if (file.startsWith('supabase/functions/_tests/')) return 'edge';
  if (file.startsWith('apps/admin/e2e/')) return 'e2e-admin';
  if (file.startsWith('apps/mobile/e2e/pwa/')) return 'pwa';
  if (file.startsWith('apps/mobile/e2e/maestro/')) return 'maestro';
  if (tipo === 'build') return 'build';
  // controlli 'ci' scritti in Vitest che leggono il DB locale (es. TC-207 db:types): vanno con lo stack Supabase
  if (tipo === 'ci' && file.endsWith('.test.ts')) return 'integ';
  if (file.endsWith('.test.ts')) return 'unit';
  return null; // ci, manuale, workflow
};

export function run(mode) {
  const args = process.argv.slice(2);
  const only = args.includes('--layer') ? args[args.indexOf('--layer') + 1] : null;
  const ci = !!process.env.CI;

  let scelti = tickets;
  if (mode === 'gate') {
    const st = JSON.parse(readFileSync('sviluppo/ticket-fatti.json', 'utf8'));
    scelti = [...st.fatti, ...(st.in_corso ? [st.in_corso] : [])];
  }
  const set = new Set(scelti);
  const sel = tests.filter((t) => set.has(t.t) && t.tipo !== 'manuale' && (mode === 'all' || !t.acc));

  const byLayer = {};
  for (const t of sel)
    for (const f of t.file
      .split(' · ')
      .map((s) => s.trim())
      .filter(Boolean)) {
      const l = LAYER_OF(t.tipo, f);
      if (!l) continue;
      (byLayer[l] ??= new Set()).add(f);
    }

  console.log(`[${mode}] ticket: ${scelti.join(' ') || 'nessuno'}`);
  const need = {
    db: 'Postgres di Supabase (supabase start)',
    integ: 'stack Supabase',
    edge: 'stack Supabase + Deno',
    maestro: 'emulatore Android',
  };
  let failed = 0;
  const sh = (cmd, a) => {
    console.log(`$ ${cmd} ${a.join(' ')}`);
    const r = spawnSync(cmd, a, { stdio: 'inherit', shell: process.platform === 'win32' });
    if (r.status !== 0) failed++;
  };

  for (const layer of ['unit', 'build', 'db', 'integ', 'edge', 'e2e-admin', 'pwa', 'maestro']) {
    if (only && only !== layer) continue;
    const files = [...(byLayer[layer] ?? [])];
    if (!files.length) continue;
    // Gli strati che hanno bisogno di Docker o dell'emulatore girano solo in CI (RISPOSTE secondo giro, 2).
    if (need[layer] && !ci && !only) {
      console.log(`· ${layer}: ${files.length} file, non eseguiti qui (serve ${need[layer]}: solo in CI)`);
      continue;
    }
    const missing = files.filter((f) => !existsSync(f));
    if (missing.length) {
      console.log(`✗ ${layer}: file mancanti ${missing.join(', ')}`);
      failed++;
    }
    const present = files.filter((f) => existsSync(f));
    if (!present.length) continue;
    if (layer === 'build') {
      // alcuni controlli leggono apps/mobile/dist (TC-260, TC-272) e apps/admin/out (TC-272); t01-build li rifà:
      // export prima, poi un file alla volta
      if (present.some((f) => /t06-pwa|t07-secrets/.test(f))) sh('pnpm', ['--filter', '@ephorax/mobile', 'web:build']);
      if (present.some((f) => /t07-secrets/.test(f))) sh('pnpm', ['--filter', '@ephorax/admin', 'build']);
      sh('pnpm', ['exec', 'vitest', 'run', '--no-file-parallelism', ...present]);
    } else if (layer === 'unit' || layer === 'integ') sh('pnpm', ['exec', 'vitest', 'run', ...present]);
    else if (layer === 'db') sh('pnpm', ['exec', 'supabase', 'test', 'db', ...present]);
    else if (layer === 'edge') sh('deno', ['test', '-A', '--no-check=remote', '--config', 'supabase/functions/deno.json', ...present]);
    else if (layer === 'e2e-admin')
      sh('pnpm', [
        '--filter',
        '@ephorax/admin',
        'exec',
        'playwright',
        'test',
        ...present.map((f) => f.replace('apps/admin/', '')),
      ]);
    else if (layer === 'pwa')
      sh('pnpm', [
        '--filter',
        '@ephorax/mobile',
        'exec',
        'playwright',
        'test',
        ...present.map((f) => f.replace('apps/mobile/', '')),
      ]);
    else if (layer === 'maestro') {
      // server di controllo (reset, orologio, posizione, codici TOTP) in un processo a parte: spawnSync blocca questo.
      // Le variabili arrivano ai flussi come MAESTRO_* (Maestro le legge da sole), così non finiscono nel log.
      const ctl = spawn(process.execPath, ['scripts/e2e-control.mjs'], { stdio: 'inherit' });
      for (const [k, v] of Object.entries(maestroEnv())) process.env[`MAESTRO_${k}`] = v;
      // si parte solo quando il server di controllo risponde (altrimenti il primo /reset dei flussi fallisce)
      spawnSync(process.execPath, ['-e', WAIT_CTL], { stdio: 'inherit' });
      // log e schermate dei passi in .maestro-out (la CI li stampa se un flusso fallisce)
      // Maestro gira sulla cartella dei flussi (così _lib/, con scontrino.jpg per addMedia, fa parte del workspace;
      // con un elenco di file il workspace sono solo quei file). Quali flussi: una config temporanea con `flows`.
      const dir = 'apps/mobile/e2e/maestro';
      // MAESTRO_SHARD=i/n (CI): solo un flusso ogni n, partendo dall'i-esimo; n job in parallelo invece di uno
      // (08/12/2026, repo pubblico: minuti di Actions gratis)
      const [si, sn] = (process.env.MAESTRO_SHARD ?? '1/1').split('/').map(Number);
      const flows = [...present].sort().filter((_, i) => i % sn === si - 1);
      console.log(`maestro: ${flows.length} flussi su ${present.length} (parte ${si}/${sn})`);
      mkdirSync('.maestro-run', { recursive: true });
      writeFileSync('.maestro-run/config.yaml', `flows:\n${flows.map((f) => `  - "${f.slice(dir.length + 1)}"`).join('\n')}\n`);
      sh('maestro', ['test', '--debug-output', '.maestro-out', '--config', '.maestro-run/config.yaml', dir]);
      ctl.kill();
    }
  }
  console.log(failed ? `[${mode}] ${failed} strati rossi` : `[${mode}] verde`);
  process.exit(failed ? 1 : 0);
}
