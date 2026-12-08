// D-79 [S-2b] squillo SOS ad app chiusa: lettura dei messaggi di soli dati della funzione push.
import { describe, expect, test } from 'vitest';
import { ringIds, ringMessage, ringPath } from '../sos/ringData';

const SOS = '22222222-2222-2222-2222-222222222222';
const data = { kind: 'sos', ring: true, sos_id: SOS, title: 'SOS', body: 'Luca Testa ha chiesto aiuto. Tocca per la posizione', url: `ephorax://sos/${SOS}` };

describe('D-79 [S-2b] messaggi dello squillo', () => {
  test('squillo: dalle forme del task di expo-notifications', () => {
    const want = { kind: 'ring', sosId: SOS, title: 'SOS', body: data.body, url: data.url };
    expect(ringMessage({ data })).toEqual(want);
    expect(ringMessage({ data: { body: JSON.stringify(data) } })).toEqual(want);
    expect(ringMessage({ data: { dataString: JSON.stringify(data) } })).toEqual(want);
    expect(ringMessage({ notification: { request: { content: { data } } } })).toEqual(want);
    expect(ringMessage({ data: { ...data, ring: 'true' } })).toEqual(want);
  });
  test('stop alla chiusura dell SOS', () => {
    expect(ringMessage({ data: { kind: 'sos_stop', sos_id: SOS } })).toEqual({ kind: 'stop', sosId: SOS });
  });
  test('altri messaggi: niente', () => {
    expect(ringMessage({ data: { kind: 'sos_low', sos_id: SOS } })).toBeNull();
    expect(ringMessage({ data: { kind: 'sos', sos_id: SOS } })).toBeNull();
    expect(ringMessage({ data: { body: 'testo normale' } })).toBeNull();
    expect(ringMessage(null)).toBeNull();
  });
  test('id delle notifiche e percorso di M-22b', () => {
    expect(ringIds(SOS)).toEqual({ ring: `sos-${SOS}`, after: `sos-${SOS}-after` });
    expect(ringPath({ url: data.url, sosId: SOS })).toBe(`/sos/${SOS}`);
    expect(ringPath({ url: null, sosId: SOS })).toBe(`/sos/${SOS}`);
  });
});
