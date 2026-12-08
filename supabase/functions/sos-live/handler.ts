// sos-live (07; D-69 S-9, D-75): diretta audio/video dell'SOS attraverso il Cloudflare Realtime SFU, senza registrare.
// Il telefono non parla mai con l'API dell'SFU: questa funzione tiene il token (CF_REALTIME_TOKEN) e, prima di ogni
// chiamata all'SFU, chiede alle RPC di 0031_sos_live.sql (con il JWT di chi chiama) se può:
//   publish  → solo chi ha mandato l'SOS, finché è aperto (sos_live_publish_check, sos_live_started)
//   stop     → chi l'ha mandato ferma la diretta (app in secondo piano o chiusa; sos_live_stop)
//   view     → chi vede l'SOS (admin, TL del turno, chi l'ha ricevuto), non chi l'ha mandato (sos_live_view_check)
//   answer   → risposta SDP di chi guarda, sulla propria sessione (sos_live_session)
//   leave    → chi guarda chiude la propria sessione (sos_live_viewer_ended)
//   close    → dal database alla chiusura dell'SOS (trigger sos_live_on_resolve, header segreto): chiude tutto
// Errori nella forma delle altre funzioni ({ ok: false, error: { code } }, codici di 07).
import { AppError, ok, type ErrorCode } from '../_shared/admin.ts';
import { SfuError, type Sdp, type Sfu } from '../_shared/sfu.ts';

export const TRACK_NAMES = ['audio', 'video'] as const;
type TrackName = (typeof TRACK_NAMES)[number];
const MAX_SDP = 20_000;

export interface Track {
  mid: string;
  trackName: string;
}
interface CloseItem {
  session_id: string;
  tracks: Track[];
}

/** RPC con il JWT di chi chiama: ritorna `data` della risposta { ok, data } o lancia AppError col codice di 07. */
export type Rpc = (fn: string, args: Record<string, unknown>) => Promise<Record<string, unknown> | null>;

export interface Deps {
  rpc: Rpc;
  sfu: Sfu | null;
  fromDatabase: boolean;
}

const CODES: ErrorCode[] = ['NOT_AUTHENTICATED', 'FORBIDDEN', 'NOT_FOUND', 'VALIDATION', 'INVALID_STATE'];
/** Errore di Postgres → codice di 07 (le RPC alzano il codice come messaggio). */
export function rpcError(message: string | undefined): AppError {
  const c = CODES.find((x) => x === message);
  return c ? new AppError(c) : new AppError('INVALID_STATE', { rpc: message ?? 'error' });
}

const str = (v: unknown) => (typeof v === 'string' && v.length > 0 && v.length <= 200 ? v : null);
const uuid = (v: unknown) => (typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v) ? v : null);

function sdp(v: unknown, type: Sdp['type']): Sdp {
  const o = v as Partial<Sdp> | null;
  if (!o || o.type !== type || typeof o.sdp !== 'string' || !o.sdp || o.sdp.length > MAX_SDP)
    throw new AppError('VALIDATION');
  return { type, sdp: o.sdp };
}

function tracksOf(v: unknown): Track[] {
  if (!Array.isArray(v)) return [];
  return v.filter((t): t is Track => !!t && typeof t.mid === 'string' && typeof t.trackName === 'string');
}

/** Chiude sessioni sull'SFU senza fermarsi agli errori (sessione già scaduta, telefono già sparito). */
async function closeAll(sfu: Sfu | null, items: unknown): Promise<number> {
  if (!sfu || !Array.isArray(items)) return 0;
  let n = 0;
  for (const it of items as CloseItem[]) {
    const mids = tracksOf(it?.tracks).map((t) => t.mid);
    if (!str(it?.session_id) || !mids.length) continue;
    try {
      await sfu.close(it.session_id, mids);
      n++;
    } catch {
      // già chiusa o scaduta: niente traffico comunque
    }
  }
  return n;
}

function needSfu(sfu: Sfu | null): Sfu {
  // Cloudflare Realtime non configurato (CF_REALTIME_APP_ID / CF_REALTIME_TOKEN mancanti): niente diretta
  if (!sfu) throw new AppError('INVALID_STATE', { sfu: 'not_configured' });
  return sfu;
}

async function sfuCall<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof SfuError) throw new AppError('INVALID_STATE', { sfu: e.code });
    throw e;
  }
}

export async function sosLive(body: Record<string, unknown>, d: Deps): Promise<Response> {
  const action = body.action;

  if (action === 'close') {
    // solo dal database (trigger alla chiusura dell'SOS), con l'header segreto
    if (!d.fromDatabase) throw new AppError('FORBIDDEN');
    return ok({ closed: await closeAll(d.sfu, body.sessions) });
  }

  if (action === 'publish') {
    const sosId = uuid(body.sos_id);
    if (!sosId) throw new AppError('VALIDATION');
    const offer = sdp(body.offer, 'offer');
    const mids = (body.mids ?? {}) as Partial<Record<TrackName, unknown>>;
    const tracks: Track[] = TRACK_NAMES.filter((n) => str(mids[n])).map((n) => ({
      mid: String(mids[n]),
      trackName: n,
    }));
    if (!tracks.length) throw new AppError('VALIDATION');
    await d.rpc('sos_live_publish_check', { p_sos_id: sosId }); // prima di spendere una sessione SFU
    const sfu = needSfu(d.sfu);
    const sessionId = await sfuCall(sfu.newSession());
    const r = await sfuCall(sfu.publish(sessionId, offer, tracks));
    if (r.tracks?.some((t) => t.errorCode) || r.sessionDescription?.type !== 'answer') {
      await closeAll(sfu, [{ session_id: sessionId, tracks }]);
      throw new AppError('INVALID_STATE', { sfu: 'tracks' });
    }
    const started = await d.rpc('sos_live_started', { p_sos_id: sosId, p_session_id: sessionId, p_tracks: tracks });
    await closeAll(sfu, started?.close); // diretta precedente e chi la guardava: si ricollegano alla nuova
    return ok({ session_id: sessionId, answer: r.sessionDescription });
  }

  if (action === 'stop') {
    const sosId = uuid(body.sos_id);
    if (!sosId) throw new AppError('VALIDATION');
    const r = await d.rpc('sos_live_stop', { p_sos_id: sosId });
    return ok({ closed: await closeAll(d.sfu, r?.close) });
  }

  if (action === 'view') {
    const sosId = uuid(body.sos_id);
    if (!sosId) throw new AppError('VALIDATION');
    const pub = await d.rpc('sos_live_view_check', { p_sos_id: sosId }); // prima di creare la sessione SFU
    const from = str(pub?.session_id);
    const names = tracksOf(pub?.tracks).map((t) => t.trackName);
    if (!from || !names.length) throw new AppError('INVALID_STATE');
    const sfu = needSfu(d.sfu);
    const sessionId = await sfuCall(sfu.newSession());
    const r = await sfuCall(sfu.pull(sessionId, from, names));
    const got = (r.tracks ?? [])
      .filter((t) => !t.errorCode && t.mid)
      .map((t) => ({ mid: t.mid!, trackName: t.trackName }));
    if (!got.length || r.sessionDescription?.type !== 'offer') throw new AppError('INVALID_STATE', { sfu: 'pull' });
    await d.rpc('sos_live_viewer_started', { p_sos_id: sosId, p_session_id: sessionId, p_tracks: got });
    return ok({ session_id: sessionId, offer: r.sessionDescription });
  }

  if (action === 'answer') {
    const sessionId = str(body.session_id);
    if (!sessionId) throw new AppError('VALIDATION');
    const answer = sdp(body.answer, 'answer');
    const s = await d.rpc('sos_live_session', { p_session_id: sessionId }); // solo la propria, a SOS aperto
    if (s?.role !== 'viewer') throw new AppError('FORBIDDEN');
    await sfuCall(needSfu(d.sfu).renegotiate(sessionId, answer));
    return ok(null);
  }

  if (action === 'leave') {
    const sessionId = str(body.session_id);
    if (!sessionId) throw new AppError('VALIDATION');
    const r = await d.rpc('sos_live_viewer_ended', { p_session_id: sessionId });
    return ok({ closed: await closeAll(d.sfu, [{ session_id: sessionId, tracks: r?.tracks }]) });
  }

  throw new AppError('VALIDATION', { action });
}
