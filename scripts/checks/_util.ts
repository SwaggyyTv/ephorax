// Aiuti comuni ai controlli di build e configurazione (scripts/checks).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const ROOT = resolve(__dirname, '../..');
export const at = (...p: string[]) => join(ROOT, ...p);
export const read = (...p: string[]) => readFileSync(at(...p), 'utf8');

/** JSON con commenti (wrangler.jsonc, config.jsonc): toglie // e /* *\/ fuori dalle stringhe e le virgole finali. */
export function readJsonc(...p: string[]): Record<string, unknown> {
  const src = read(...p);
  let out = '';
  for (let i = 0, inStr = false; i < src.length; i++) {
    const c = src[i]!;
    if (inStr) {
      out += c;
      if (c === '\\') out += src[++i] ?? '';
      else if (c === '"') inStr = false;
    } else if (c === '"') {
      inStr = true;
      out += c;
    } else if (c === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i++;
      out += '\n';
    } else if (c === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i++;
    } else out += c;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1')) as Record<string, unknown>;
}

/** Tutti i file sotto una cartella (relativa alla radice), saltando node_modules. */
export function walk(dir: string, filter: (f: string) => boolean = () => true): string[] {
  const abs = at(dir);
  if (!existsSync(abs)) throw new Error(`manca la cartella ${dir}`);
  const out: string[] = [];
  const go = (d: string) => {
    for (const f of readdirSync(d)) {
      if (f === 'node_modules') continue;
      const p = join(d, f);
      if (statSync(p).isDirectory()) go(p);
      else if (filter(p)) out.push(p);
    }
  };
  go(abs);
  return out;
}

/** Intestazioni di un file _headers di Cloudflare per il percorso /*: nome minuscolo → valore. */
export function parseHeaders(src: string): Record<string, string> {
  const out: Record<string, string> = {};
  let inAll = false;
  for (const line of src.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      inAll = line.trim() === '/*';
      continue;
    }
    if (!inAll) continue;
    const i = line.indexOf(':');
    if (i > 0) out[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  return out;
}
