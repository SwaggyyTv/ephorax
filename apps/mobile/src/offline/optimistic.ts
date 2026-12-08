// 12 Coda locale regola 2: stato di Timbra = cache del server + azioni in coda. T-17, TC-327.
import type { OutboxRow } from './types';

export interface ServerEntry {
  shiftId: string;
  clockInAt: string; // ISO
  clockOutAt: string | null;
  endRequestedAt: string | null;
  breaks: { startedAt: string; endedAt: string | null }[];
}

/** T-17: un inizio turno ancora in coda vale come timbratura aperta (scheda di apertura Timbra, servizio SOS pronto). */
export const hasQueuedPunchIn = (queued: Pick<OutboxRow, 'rpc'>[]) => queued.some((r) => r.rpc === 'punch_in');

export type TimbraStatus = 'idle' | 'in_service' | 'on_break' | 'end_requested' | 'done';

const atOf = (r: OutboxRow) => {
  const v = r.params.p_device_at;
  return typeof v === 'string' ? Date.parse(v) : r.created_at;
};

export function timbraState(
  cache: ServerEntry | null,
  queued: OutboxRow[],
  now: number,
): { status: TimbraStatus; workedMs: number; pausedMs: number; queuedCount: number; endRequestedAt: number | null } {
  let clockIn = cache ? Date.parse(cache.clockInAt) : null;
  const clockOut = cache?.clockOutAt ? Date.parse(cache.clockOutAt) : null;
  let endReq = cache?.endRequestedAt ? Date.parse(cache.endRequestedAt) : null;
  const breaks = (cache?.breaks ?? []).map((b) => ({
    s: Date.parse(b.startedAt),
    e: b.endedAt ? Date.parse(b.endedAt) : null,
  }));
  // le azioni in coda di questo turno (o tutte, se il turno non è ancora noto dalla cache), in ordine
  const mine = queued
    .filter((r) => !cache || r.shift_id === cache.shiftId || r.shift_id === null)
    .sort((a, b) => a.created_at - b.created_at);
  for (const r of mine) {
    const t = atOf(r);
    if (r.rpc === 'punch_in' && clockIn === null) clockIn = t;
    else if (r.rpc === 'start_break' && !breaks.some((b) => b.e === null)) breaks.push({ s: t, e: null });
    else if (r.rpc === 'end_break') {
      const open = breaks.find((b) => b.e === null);
      if (open) open.e = t;
    } else if (r.rpc === 'request_end' && endReq === null) {
      endReq = t;
      // R-25: la richiesta di fine chiude la pausa aperta all'ora della richiesta
      const open = breaks.find((b) => b.e === null);
      if (open) open.e = t;
    }
  }
  const queuedCount = queued.length;
  if (clockIn === null) return { status: 'idle', workedMs: 0, pausedMs: 0, queuedCount, endRequestedAt: null };
  const end = clockOut ?? now;
  const paused = breaks.reduce((sum, b) => sum + Math.max(0, Math.min(b.e ?? end, end) - Math.min(b.s, end)), 0);
  const workedMs = Math.max(0, end - clockIn - paused);
  const status: TimbraStatus =
    clockOut !== null
      ? 'done'
      : endReq !== null
        ? 'end_requested'
        : breaks.some((b) => b.e === null)
          ? 'on_break'
          : 'in_service';
  return { status, workedMs, pausedMs: paused, queuedCount, endRequestedAt: endReq };
}
