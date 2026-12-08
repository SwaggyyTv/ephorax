// D-69 S-9 (D-75): finché il suo SOS è aperto e l'app è davanti, l'APK di chi l'ha mandato manda microfono e telecamera
// posteriore al Cloudflare Realtime SFU (360p, 15 fps, bitrate limitato: sos/liveSignal.ts). Niente registrazione:
// nessun registratore, niente file, l'SFU inoltra e basta. Con l'app in secondo piano o a SOS chiuso le tracce si
// fermano, la PeerConnection si chiude e la Edge Function chiude le sessioni sull'SFU (stop); alla chiusura dell'SOS
// lo fa anche il database (trigger sos_live_on_resolve), se il telefono non ci riesce. La posizione dal vivo (S-8) e il
// servizio SOS (S-7) non cambiano. Permessi chiesti quando parte l'SOS; se negati, niente diretta e l'SOS va avanti.
import { useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import { MediaStream, RTCPeerConnection, mediaDevices } from 'react-native-webrtc';
import { liveInvoke } from './liveApi';
import {
  ICE_SERVERS,
  MEDIA_CONSTRAINTS,
  RETRY_MS,
  publishOffer,
  sendEncodings,
  shouldPublish,
  type PcLike,
} from './liveSignal';

/** Microfono e telecamera permessi? Anche uno solo basta (diretta solo audio o solo video). */
async function permitted(): Promise<{ audio: boolean; video: boolean }> {
  if (Platform.OS !== 'android') return { audio: false, video: false };
  const { CAMERA, RECORD_AUDIO } = PermissionsAndroid.PERMISSIONS;
  const r = await PermissionsAndroid.requestMultiple([CAMERA, RECORD_AUDIO]);
  return { audio: r[RECORD_AUDIO] === 'granted', video: r[CAMERA] === 'granted' };
}

export function useSosLivePublish(sosId: string | null) {
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!sosId || !shouldPublish({ sosId, active, os: Platform.OS })) return;
    let stopped = false;
    let stream: MediaStream | null = null;
    let pc: RTCPeerConnection | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    const again = () => {
      if (!stopped && !retry) retry = setTimeout(() => setAttempt((a) => a + 1), RETRY_MS);
    };
    void (async () => {
      try {
        const ok = await permitted();
        if ((!ok.audio && !ok.video) || stopped) return;
        const s = await mediaDevices.getUserMedia({
          audio: ok.audio,
          video: ok.video ? MEDIA_CONSTRAINTS.video : false,
        });
        stream = s;
        if (stopped) return;
        const p = new RTCPeerConnection({ iceServers: ICE_SERVERS, bundlePolicy: 'max-bundle' });
        pc = p;
        for (const track of s.getTracks())
          p.addTransceiver(track, { direction: 'sendonly', streams: [s], sendEncodings: sendEncodings(track.kind) });
        p.addEventListener('connectionstatechange', () => {
          if (p.connectionState === 'failed') again();
        });
        await publishOffer(p as unknown as PcLike, sosId, liveInvoke);
      } catch {
        // rete, SFU non configurato o non raggiungibile: si riprova; l'SOS e la posizione dal vivo vanno avanti
        again();
      }
    })();
    return () => {
      stopped = true;
      if (retry) clearTimeout(retry);
      stream?.getTracks().forEach((t) => t.stop());
      pc?.close();
      // chiude le sessioni sull'SFU (anche di chi guardava); a SOS già chiuso non c'è niente da chiudere
      void liveInvoke({ action: 'stop', sos_id: sosId }).catch(() => undefined);
    };
  }, [sosId, active, attempt]);
}
