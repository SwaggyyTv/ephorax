// R-02, R-03. Copia in SQL: fn_work_minutes (T-16).
import { notImplemented } from './notimpl';

export interface BreakLite { startedAt: Date; endedAt: Date | null }
export interface EntryLite { clockInAt: Date; clockOutAt: Date | null }

/** R-02 minuti lavorati: (uscita ?? now) - entrata - pause, mai negativo. */
export function workMinutes(_entry: EntryLite, _breaks: BreakLite[], _now: Date): number {
  return notImplemented('workMinutes (T-05)');
}
/** R-03 minuti di pausa. */
export function breakMinutes(_breaks: BreakLite[], _now: Date): number {
  return notImplemented('breakMinutes (T-05)');
}
