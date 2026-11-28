// T-17: stato ottimistico di Timbra (docs/13 TC-327; docs/12 Coda locale regola 2; R-02).
import { describe, expect, test } from 'vitest';
import { timbraState } from '../offline/optimistic';
import type { OutboxRow } from '../offline/types';

const at = (h: number, m: number) => Date.UTC(2026, 10, 26, h - 1, m); // Europe/Rome = UTC+1
const iso = (h: number, m: number) => new Date(at(h, m)).toISOString();
const q = (id: string, rpc: OutboxRow['rpc'], h: number, m: number): OutboxRow => ({
  client_op_id: id,
  profile_id: 'mp',
  shift_id: 's3',
  rpc,
  params: { p_shift_id: 's3', p_device_at: iso(h, m) },
  file_uri: null,
  created_at: at(h, m),
  attempts: 0,
  last_error: null,
});
const cache = { shiftId: 's3', clockInAt: iso(7, 30), clockOutAt: null, endRequestedAt: null, breaks: [] };

describe('T-17 stato ottimistico', () => {
  test('TC-327 [T-17] cache del server + pausa in coda → "In pausa", timer fermo all\'inizio della pausa', () => {
    const s = timbraState(cache, [q('b', 'start_break', 13, 0)], at(13, 20));
    expect(s.status).toBe('on_break');
    expect(s.workedMs).toBe((13 * 60 - (7 * 60 + 30)) * 60_000);
    expect(s.queuedCount).toBe(1);
  });

  test('TC-327 [T-17] fine pausa in coda → di nuovo in servizio, la pausa non conta', () => {
    const s = timbraState(cache, [q('b', 'start_break', 13, 0), q('c', 'end_break', 13, 30)], at(14, 0));
    expect(s.status).toBe('in_service');
    expect(s.workedMs).toBe((14 * 60 - (7 * 60 + 30) - 30) * 60_000);
  });

  test('TC-327 [T-17] entrata solo in coda → in servizio dall\'orario della pressione', () => {
    const s = timbraState(null, [q('a', 'punch_in', 7, 31)], at(8, 1));
    expect(s.status).toBe('in_service');
    expect(s.workedMs).toBe(30 * 60_000);
  });

  test('TC-327 [T-17] richiesta di fine in coda → end_requested', () => {
    expect(timbraState(cache, [q('e', 'request_end', 19, 0)], at(19, 5)).status).toBe('end_requested');
  });
});
