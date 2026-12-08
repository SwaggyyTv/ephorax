// D-69 S-9 (D-75): diretta audio/video dell'SOS attraverso il Cloudflare Realtime SFU, senza registrazione.
// Parte comune a telefono (react-native-webrtc) e PWA (WebRTC del browser): qualità bassa per consumare poco (il piano
// gratuito è di 1.000 GB al mese di traffico in uscita dall'SFU), scambio SDP con la Edge Function sos-live (il token
// dell'SFU sta solo lì), quando mandare la diretta. Nessuna dipendenza da React Native: si prova con Vitest.

/** STUN di Cloudflare: l'SFU ha indirizzi pubblici, basta sapere il proprio (niente TURN: D-75). */
export const ICE_SERVERS = [{ urls: 'stun:stun.cloudflare.com:3478' }];

/** Video 360p a 15 fotogrammi al secondo, al massimo 350 kbit/s; audio al massimo 32 kbit/s (D-75). */
export const VIDEO = { width: 640, height: 360, frameRate: 15 } as const;
export const MAX_VIDEO_BPS = 350_000;
export const MAX_AUDIO_BPS = 32_000;

/** Ritento dopo un errore (rete, permesso appena dato, SFU non raggiungibile). */
export const RETRY_MS = 15_000;

export function sendEncodings(kind: string): { maxBitrate: number; maxFramerate?: number }[] {
  return kind === 'video'
    ? [{ maxBitrate: MAX_VIDEO_BPS, maxFramerate: VIDEO.frameRate }]
    : [{ maxBitrate: MAX_AUDIO_BPS }];
}

/** Vincoli di getUserMedia: telecamera posteriore (fa vedere dove si è, D-75), 360p, 15 fps. */
export const MEDIA_CONSTRAINTS = {
  audio: true,
  video: { facingMode: 'environment', width: VIDEO.width, height: VIDEO.height, frameRate: VIDEO.frameRate },
} as const;

/**
 * Chi ha mandato l'SOS manda la diretta solo dall'APK (D-71: dall'iPhone non parte), solo con l'SOS aperto e solo con
 * l'app davanti: Android non dà telecamera e microfono a un'app in secondo piano senza un servizio di quel tipo, e
 * così la diretta si ferma da sola quando il telefono torna in tasca (D-75).
 */
export function shouldPublish(p: { sosId: string | null; active: boolean; os: string }): boolean {
  return !!p.sosId && p.active && p.os === 'android';
}

export interface Desc {
  type: string;
  sdp?: string;
}

/** Quello che serve di una RTCPeerConnection (browser o react-native-webrtc). */
export interface PcLike {
  createOffer(): Promise<Desc>;
  createAnswer(): Promise<Desc>;
  setLocalDescription(d: Desc): Promise<void>;
  setRemoteDescription(d: Desc): Promise<void>;
  getTransceivers(): { mid: string | null; receiver: { track: { kind: string } | null } }[];
}

/** Chiamata alla Edge Function sos-live: ritorna `data` o lancia un errore col codice di 07. */
export type Invoke = (body: Record<string, unknown>) => Promise<Record<string, unknown> | null>;

/** Chi l'ha mandato: offerta con le sue tracce → risposta dell'SFU. Ritorna la sessione SFU. */
export async function publishOffer(pc: PcLike, sosId: string, invoke: Invoke): Promise<string> {
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  const mids: Record<string, string> = {};
  for (const t of pc.getTransceivers()) {
    const kind = t.receiver.track?.kind;
    if (t.mid !== null && (kind === 'audio' || kind === 'video')) mids[kind] = t.mid;
  }
  const r = await invoke({ action: 'publish', sos_id: sosId, offer: { type: 'offer', sdp: offer.sdp }, mids });
  const answer = r?.answer as Desc | undefined;
  if (!answer?.sdp || typeof r?.session_id !== 'string') throw new Error('INVALID_STATE');
  await pc.setRemoteDescription(answer);
  return r.session_id;
}

/** Chi guarda: l'SFU manda l'offerta con le tracce di chi l'ha mandato, il telefono risponde. Ritorna la sessione SFU. */
export async function viewAnswer(pc: PcLike, sosId: string, invoke: Invoke): Promise<string> {
  const r = await invoke({ action: 'view', sos_id: sosId });
  const offer = r?.offer as Desc | undefined;
  if (!offer?.sdp || typeof r?.session_id !== 'string') throw new Error('INVALID_STATE');
  await pc.setRemoteDescription(offer);
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  await invoke({ action: 'answer', session_id: r.session_id, answer: { type: 'answer', sdp: answer.sdp } });
  return r.session_id;
}
