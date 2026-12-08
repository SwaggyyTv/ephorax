// D-69 tasti del volume: conteggio delle pressioni (D-74, da confermare: 4 entro 3 s, su e giù valgono uguale, pausa di
// 10 s dopo un invio). Puro, per i test (TC-444).
export const PRESSES = 4;
export const WINDOW_MS = 3_000;
export const COOLDOWN_MS = 10_000;
// "Stai attivando SOS" aperta e i tasti continuano: altre 4 pressioni entro 5 s mandano l'SOS anche senza toccare
// Invia SOS (Andrea 08/12/2026: se non risponde ma le pressioni continuano, manda comunque; 5 s scelta di sviluppo)
export const CONFIRM_WINDOW_MS = 5_000;

/** Contatore delle pressioni: true alla pressione che completa le 4 entro `windowMs` (fuori dalla pausa dopo un invio). */
export function pressCounter(windowMs = WINDOW_MS, cooldownMs = COOLDOWN_MS) {
  let times: number[] = [];
  let firedAt = -Infinity;
  return (now: number): boolean => {
    if (now - firedAt < cooldownMs) return false;
    times = [...times.filter((t) => now - t < windowMs), now];
    if (times.length < PRESSES) return false;
    times = [];
    firedAt = now;
    return true;
  };
}
