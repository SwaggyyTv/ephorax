// 09 A-02: corsie per gli eventi sovrapposti nella vista Settimana (algoritmo del mockup, layoutDay).
import { notImplemented } from '../notimpl';

/** a, b = minuti dall'inizio del giorno. Ritorna i segmenti con la corsia `lane` e il numero di corsie `n` del loro gruppo. */
export function layoutDay<T extends { a: number; b: number }>(_segs: T[]): (T & { lane: number; n: number })[] {
  return notImplemented('layoutDay');
}
