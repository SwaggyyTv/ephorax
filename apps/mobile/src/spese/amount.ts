// Importo del foglio Nuova spesa (M-14; D-61 punto 6, deciso da Andrea il 04/12/2026): si scrive in euro,
// "12,50" o "12" (= 12,00 €); punto o virgola per i decimali, al massimo due. Alla RPC va in centesimi interi.

/** Testo accettato mentre si scrive: cifre, una virgola, al massimo due decimali, al massimo 5.000 € (R-71). */
export function amountText(prev: string, next: string): string {
  const s = next.replace(/\s|€/g, '').replace('.', ',');
  if (!/^\d{0,4}(,\d{0,2})?$/.test(s)) return prev;
  return centsFromEuro(s) > 500_000 ? prev : s;
}

/** "12,50" → 1250; "12" → 1200; "0,5" → 50; vuoto → 0. */
export function centsFromEuro(s: string): number {
  const [int = '', dec = ''] = s.replace('.', ',').split(',');
  return Number(int || '0') * 100 + Number((dec + '00').slice(0, 2));
}
