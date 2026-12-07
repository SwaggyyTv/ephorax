// D-69 tasti del volume: conteggio delle pressioni (D-74, da confermare: 4 entro 3 s, su e giù valgono uguale, pausa di
// 10 s dopo un invio). Puro, per i test (TC-444).
export const PRESSES = 4;
export const WINDOW_MS = 3_000;
export const COOLDOWN_MS = 10_000;

/** Contatore delle pressioni: true alla pressione che completa le 4 entro 3 s (fuori dalla pausa dopo un invio). */
export function pressCounter() {
  let times: number[] = [];
  let firedAt = -Infinity;
  return (now: number): boolean => {
    if (now - firedAt < COOLDOWN_MS) return false;
    times = [...times.filter((t) => now - t < WINDOW_MS), now];
    if (times.length < PRESSES) return false;
    times = [];
    firedAt = now;
    return true;
  };
}
