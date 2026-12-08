// TC-450 [T-33] D-69 S-9 (D-75): diretta dell'SOS lato telefono, con una PeerConnection e una Edge Function finte.
// Quando si manda (solo APK, SOS aperto, app davanti), qualità bassa per il traffico, scambio SDP con sos-live.
import { describe, expect, test } from 'vitest';
import {
  ICE_SERVERS,
  MAX_AUDIO_BPS,
  MAX_VIDEO_BPS,
  MEDIA_CONSTRAINTS,
  publishOffer,
  sendEncodings,
  shouldPublish,
  viewAnswer,
  type Desc,
  type Invoke,
  type PcLike,
} from '../sos/liveSignal';

function fakePc(mids: [string, 'audio' | 'video'][] = []) {
  const log: string[] = [];
  const pc: PcLike = {
    createOffer: async () => ({ type: 'offer', sdp: 'offerta-telefono' }),
    createAnswer: async () => ({ type: 'answer', sdp: 'risposta-telefono' }),
    setLocalDescription: async (d: Desc) => void log.push(`local ${d.type}`),
    setRemoteDescription: async (d: Desc) => void log.push(`remote ${d.type} ${d.sdp}`),
    getTransceivers: () => mids.map(([mid, kind]) => ({ mid, receiver: { track: { kind } } })),
  };
  return { pc, log };
}

function fakeInvoke(answers: Record<string, Record<string, unknown> | null>) {
  const calls: Record<string, unknown>[] = [];
  const invoke: Invoke = async (body) => {
    calls.push(body);
    return answers[String(body.action)] ?? null;
  };
  return { invoke, calls };
}

describe('T-33 SOS diretta audio/video (D-69 S-9, D-75)', () => {
  test('TC-450 [T-33] S-9 la diretta parte solo dall\'APK, con l\'SOS aperto e l\'app davanti', () => {
    expect(shouldPublish({ sosId: 'x', active: true, os: 'android' })).toBe(true);
    expect(shouldPublish({ sosId: 'x', active: false, os: 'android' })).toBe(false); // in secondo piano si ferma
    expect(shouldPublish({ sosId: null, active: true, os: 'android' })).toBe(false); // SOS chiuso
    expect(shouldPublish({ sosId: 'x', active: true, os: 'ios' })).toBe(false); // D-71
    expect(shouldPublish({ sosId: 'x', active: true, os: 'web' })).toBe(false); // PWA: solo guarda
  });

  test('TC-450 [T-33] S-9 qualità bassa: 360p, 15 fps, video ≤ 350 kbit/s, audio ≤ 32 kbit/s, telecamera posteriore', () => {
    expect(MEDIA_CONSTRAINTS.video).toEqual({ facingMode: 'environment', width: 640, height: 360, frameRate: 15 });
    expect(sendEncodings('video')).toEqual([{ maxBitrate: 350_000, maxFramerate: 15 }]);
    expect(sendEncodings('audio')).toEqual([{ maxBitrate: 32_000 }]);
    // un'ora di diretta guardata da una persona resta sotto 0,2 GB (1.000 GB al mese gratis)
    expect(((MAX_VIDEO_BPS + MAX_AUDIO_BPS) * 3600) / 8 / 1e9).toBeLessThan(0.2);
    expect(ICE_SERVERS).toEqual([{ urls: 'stun:stun.cloudflare.com:3478' }]);
  });

  test('TC-450 [T-33] S-9 publish: offerta con i mid di audio e video, risposta dell\'SFU applicata', async () => {
    const { pc, log } = fakePc([
      ['0', 'audio'],
      ['1', 'video'],
    ]);
    const { invoke, calls } = fakeInvoke({ publish: { session_id: 's1', answer: { type: 'answer', sdp: 'risposta-sfu' } } });
    expect(await publishOffer(pc, 'sos-1', invoke)).toBe('s1');
    expect(calls).toEqual([
      { action: 'publish', sos_id: 'sos-1', offer: { type: 'offer', sdp: 'offerta-telefono' }, mids: { audio: '0', video: '1' } },
    ]);
    expect(log).toEqual(['local offer', 'remote answer risposta-sfu']);
  });

  test('TC-450 [T-33] S-9 publish senza risposta valida (SFU non configurato) → errore, niente descrizione remota', async () => {
    const { pc, log } = fakePc([['0', 'audio']]);
    const { invoke } = fakeInvoke({});
    await expect(publishOffer(pc, 'sos-1', invoke)).rejects.toThrow('INVALID_STATE');
    expect(log).toEqual(['local offer']);
  });

  test('TC-450 [T-33] S-9 view: offerta dell\'SFU, risposta del telefono mandata con answer sulla stessa sessione', async () => {
    const { pc, log } = fakePc();
    const { invoke, calls } = fakeInvoke({ view: { session_id: 'v1', offer: { type: 'offer', sdp: 'offerta-sfu' } } });
    expect(await viewAnswer(pc, 'sos-1', invoke)).toBe('v1');
    expect(calls).toEqual([
      { action: 'view', sos_id: 'sos-1' },
      { action: 'answer', session_id: 'v1', answer: { type: 'answer', sdp: 'risposta-telefono' } },
    ]);
    expect(log).toEqual(['remote offer offerta-sfu', 'local answer']);
  });
});
