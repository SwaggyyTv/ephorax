// D-69 S-9 (D-75): stato della diretta per chi guarda in M-22b, uguale su APK e PWA. Parte solo con **Guarda e
// ascolta** (consuma traffico solo chi guarda davvero; nel browser l'audio parte solo dopo un tocco). Se chi l'ha
// mandato riparte con una nuova diretta (live_at cambia) ci si ricollega; si chiude con **Chiudi la diretta**,
// uscendo da M-22b o alla chiusura dell'SOS (M-22b non mostra più la diretta).
import { useEffect, useState } from 'react';
import { liveInvoke } from './liveApi';
import { ICE_SERVERS, viewAnswer, type PcLike } from './liveSignal';

export type ViewerState = 'idle' | 'connecting' | 'on' | 'error';

/** Una PeerConnection del browser o di react-native-webrtc, con quello che serve a chi guarda. */
export interface ViewerPc extends PcLike {
  addEventListener(type: 'track' | 'connectionstatechange', fn: (e: { track?: unknown }) => void): void;
  connectionState: string;
  close(): void;
}

export interface ViewerPlatform<S> {
  makePc(config: { iceServers: typeof ICE_SERVERS; bundlePolicy: 'max-bundle' }): ViewerPc;
  makeStream(): S;
  addTrack(stream: S, track: unknown): S;
}

export function useLiveViewer<S>(sosId: string, liveAt: string, p: ViewerPlatform<S>) {
  const [want, setWant] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<ViewerState>('idle');
  const [stream, setStream] = useState<S | null>(null);

  useEffect(() => {
    if (!want) {
      setState('idle');
      return;
    }
    let stopped = false;
    let session: string | null = null;
    const pc = p.makePc({ iceServers: ICE_SERVERS, bundlePolicy: 'max-bundle' });
    let s = p.makeStream();
    setState('connecting');
    pc.addEventListener('track', (e) => {
      if (stopped || !e.track) return;
      s = p.addTrack(s, e.track);
      setStream(s);
      setState('on');
    });
    pc.addEventListener('connectionstatechange', () => {
      if (!stopped && pc.connectionState === 'failed') setState('error');
    });
    viewAnswer(pc, sosId, liveInvoke).then(
      (id) => {
        session = id;
        if (stopped) void liveInvoke({ action: 'leave', session_id: id }).catch(() => undefined);
      },
      () => {
        if (!stopped) setState('error');
      },
    );
    return () => {
      stopped = true;
      pc.close();
      setStream(null);
      if (session) void liveInvoke({ action: 'leave', session_id: session }).catch(() => undefined);
    };
  }, [want, attempt, sosId, liveAt]);

  return {
    state,
    stream,
    start: () => {
      setWant(true);
      setAttempt((a) => a + 1);
    },
    stop: () => setWant(false),
  };
}
