// Date scritte a mano dall'utente (D-54, deciso da Andrea il 04/12/2026): GG-MM-AA, per esempio 24-12-26.
// Si accettano anche / e . come separatori, giorno e mese a una cifra e l'anno a quattro cifre.

/** "24-12-26" → "2026-12-24" (formato delle RPC); null se non è una data vera. */
export function isoFromInput(s: string): string | null {
  const m = /^\s*(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})\s*$/.exec(s);
  if (!m) return null;
  const d = Number(m[1]);
  const mo = Number(m[2]);
  const y = m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
