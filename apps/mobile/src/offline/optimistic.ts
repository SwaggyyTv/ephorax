// 12 Coda locale regola 2: stato di Timbra = cache del server + azioni in coda.
import { notImplemented } from '../notimpl';
import type { OutboxRow } from './types';

export interface ServerEntry {
  shiftId: string;
  clockInAt: string; // ISO
  clockOutAt: string | null;
  endRequestedAt: string | null;
  breaks: { startedAt: string; endedAt: string | null }[];
}

export type TimbraStatus = 'idle' | 'in_service' | 'on_break' | 'end_requested' | 'done';

export function timbraState(
  _cache: ServerEntry | null,
  _queued: OutboxRow[],
  _now: number,
): { status: TimbraStatus; workedMs: number; queuedCount: number } {
  return notImplemented('timbraState');
}
