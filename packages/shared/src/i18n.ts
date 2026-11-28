// Testi utente solo da i18n (CLAUDE.md; D-13: solo italiano nel primo rilascio).
// t() puro e sincrono, usato dalle regole condivise; le app usano i18next con le stesse risorse (T-06, T-09).
import it from '../i18n/it.json';

export const resources = { it: { translation: it } } as const;
export type Messages = typeof it;

/** Testo per chiave "a.b.c" con i segnaposto {{x}} sostituiti. Se la chiave manca, la chiave stessa. */
export function t(key: string, vars: Record<string, string | number> = {}): string {
  let node: unknown = it;
  for (const k of key.split('.')) node = (node as Record<string, unknown> | undefined)?.[k];
  if (typeof node !== 'string') return key;
  return node.replace(/\{\{(\w+)\}\}/g, (m, v: string) => (v in vars ? String(vars[v]) : m));
}

/** Testo per l'utente di un codice di errore di 07, senza la nota tecnica "(detail: …)" della tabella. */
export function errorText(code: string): string {
  const s = t(`errors.${code}`);
  return s === `errors.${code}` ? t('errors.INVALID_STATE') : s.replace(/\s*\(detail:.*\)$/, '');
}
