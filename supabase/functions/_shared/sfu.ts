// Cloudflare Realtime SFU (D-69 S-9, D-75): solo le chiamate che servono alla diretta dell'SOS.
// API: https://rtc.live.cloudflare.com/v1/apps/{CF_REALTIME_APP_ID}/sessions/... con il token dell'app come Bearer.
// Il token sta solo nelle variabili della Edge Function (CF_REALTIME_TOKEN): mai nei telefoni né nel repository.
// Niente registrazione: l'SFU inoltra le tracce e basta (D-69: "S-9 solo diretta, audio e video non si registrano").

export interface Sdp {
  type: 'offer' | 'answer';
  sdp: string;
}

export interface TrackRef {
  location?: 'local' | 'remote';
  mid?: string;
  trackName: string;
  sessionId?: string;
}

export interface TracksResult {
  requiresImmediateRenegotiation?: boolean;
  sessionDescription?: Sdp;
  tracks?: (TrackRef & { errorCode?: string; errorDescription?: string })[];
  errorCode?: string;
  errorDescription?: string;
}

export class SfuError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(`SFU ${status} ${code}`);
  }
}

export interface SfuOptions {
  appId: string;
  token: string;
  /** Solo test: indirizzo di un SFU finto. In produzione quello di Cloudflare. */
  base?: string;
  fetch?: typeof fetch;
}

export const SFU_BASE = 'https://rtc.live.cloudflare.com/v1';

export class Sfu {
  private base: string;
  private f: typeof fetch;
  constructor(private o: SfuOptions) {
    this.base = `${(o.base ?? SFU_BASE).replace(/\/$/, '')}/apps/${encodeURIComponent(o.appId)}`;
    this.f = o.fetch ?? fetch;
  }

  private async call<T extends { errorCode?: string }>(
    method: 'POST' | 'PUT',
    path: string,
    body?: unknown,
  ): Promise<T> {
    const res = await this.f(`${this.base}${path}`, {
      method,
      headers: { authorization: `Bearer ${this.o.token}`, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json().catch(() => ({}))) as T;
    if (!res.ok || json.errorCode) throw new SfuError(res.status, json.errorCode ?? 'http');
    return json;
  }

  /** Nuova sessione (una PeerConnection del telefono). */
  async newSession(): Promise<string> {
    const r = await this.call<{ sessionId?: string; errorCode?: string }>('POST', '/sessions/new');
    if (!r.sessionId) throw new SfuError(502, 'no_session');
    return r.sessionId;
  }

  /** Chi l'ha mandato: tracce locali con l'offerta SDP del telefono → risposta SDP. */
  publish(sessionId: string, offer: Sdp, tracks: { mid: string; trackName: string }[]): Promise<TracksResult> {
    return this.call<TracksResult>('POST', `/sessions/${encodeURIComponent(sessionId)}/tracks/new`, {
      sessionDescription: offer,
      tracks: tracks.map((t) => ({ location: 'local', mid: t.mid, trackName: t.trackName })),
    });
  }

  /** Chi guarda: tracce remote della sessione di chi l'ha mandato → offerta SDP dell'SFU (renegotiate con la risposta). */
  pull(sessionId: string, from: string, trackNames: string[]): Promise<TracksResult> {
    return this.call<TracksResult>('POST', `/sessions/${encodeURIComponent(sessionId)}/tracks/new`, {
      tracks: trackNames.map((trackName) => ({ location: 'remote', sessionId: from, trackName })),
    });
  }

  renegotiate(sessionId: string, answer: Sdp): Promise<{ errorCode?: string }> {
    return this.call('PUT', `/sessions/${encodeURIComponent(sessionId)}/renegotiate`, { sessionDescription: answer });
  }

  /** Chiude le tracce senza aspettare il telefono (force): niente più dati, niente più traffico. */
  close(sessionId: string, mids: string[]): Promise<{ errorCode?: string }> {
    return this.call('PUT', `/sessions/${encodeURIComponent(sessionId)}/tracks/close`, {
      tracks: mids.map((mid) => ({ mid })),
      force: true,
    });
  }
}

/** SFU dalle variabili della funzione; null se Cloudflare Realtime non è configurato (la diretta non parte). */
export function sfuFromEnv(env: (k: string) => string | undefined = (k) => Deno.env.get(k)): Sfu | null {
  const appId = env('CF_REALTIME_APP_ID');
  const token = env('CF_REALTIME_TOKEN');
  if (!appId || !token) return null;
  return new Sfu({ appId, token, base: env('CF_REALTIME_API') || undefined });
}
