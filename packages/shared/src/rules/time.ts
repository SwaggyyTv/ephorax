// R-02, R-03. Copia in SQL: fn_work_minutes (T-16).

export interface BreakLite { startedAt: Date; endedAt: Date | null }
export interface EntryLite { clockInAt: Date; clockOutAt: Date | null }

const MIN = 60_000;

/** R-03 minuti di pausa: Σ (ended_at ?? now) - started_at. */
export function breakMinutes(breaks: BreakLite[], now: Date): number {
  let ms = 0;
  for (const b of breaks) ms += Math.max(0, (b.endedAt ?? now).getTime() - b.startedAt.getTime());
  return Math.floor(ms / MIN);
}

/** R-02 minuti lavorati: (uscita ?? now) - entrata - pause, mai negativo. */
export function workMinutes(entry: EntryLite, breaks: BreakLite[], now: Date): number {
  const end = entry.clockOutAt ?? now;
  let ms = end.getTime() - entry.clockInAt.getTime();
  for (const b of breaks) ms -= Math.max(0, (b.endedAt ?? now).getTime() - b.startedAt.getTime());
  return Math.max(0, Math.floor(ms / MIN));
}
