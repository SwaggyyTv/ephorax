// Web Push per la PWA iPhone (02 Notifiche push; 11). T-08 punto 1, TC-275.
// Solo Web Crypto del runtime Deno, nessuna libreria: è l'alternativa di 02 a `web-push` (che usa i moduli crypto di Node).
// - Cifratura del payload: RFC 8291 (Message Encryption for Web Push) con content coding aes128gcm (RFC 8188), un record.
// - Autorizzazione: RFC 8292 (VAPID), JWT ES256 con aud = origine dell'endpoint, exp entro 12 ore.
export interface WebPushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string }; // base64url
}

export interface VapidKeys {
  publicKey: string; // base64url, punto non compresso P-256 (65 byte)
  privateKey: string; // base64url, scalare d (32 byte)
  subject: string; // mailto: o https:
}

type Bytes = Uint8Array<ArrayBuffer>;
const enc = new TextEncoder();

export const b64u = (b: Uint8Array): string => {
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const unb64u = (s: string): Bytes =>
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) =>
    c.charCodeAt(0),
  );

const cat = (...parts: Uint8Array[]): Bytes => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

async function hkdf(salt: Bytes, ikm: Bytes, info: Bytes, len: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, len * 8));
}

/** RFC 8291: un solo record aes128gcm con il payload, il delimitatore 0x02 e nessun padding. */
async function encrypt(payload: Bytes, p256dh: Bytes, auth: Bytes): Promise<Bytes> {
  const server = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const serverPub = new Uint8Array(await crypto.subtle.exportKey('raw', server.publicKey));
  const clientKey = await crypto.subtle.importKey('raw', p256dh, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: clientKey }, server.privateKey, 256),
  );
  const ikm = await hkdf(auth, shared, cat(enc.encode('WebPush: info\0'), p256dh, serverPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, cat(payload, new Uint8Array([2]))),
  );
  // intestazione RFC 8188: salt (16) | rs (4, big endian) | idlen (1) | keyid (chiave pubblica del server)
  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096);
  return cat(salt, rs, new Uint8Array([serverPub.length]), serverPub, ct);
}

/** RFC 8292: JWT ES256 firmato con la chiave privata VAPID (JWK ricostruito da d e dal punto pubblico). */
async function vapidJwt(audience: string, vapid: VapidKeys): Promise<string> {
  const pub = unb64u(vapid.publicKey);
  if (pub.length !== 65 || pub[0] !== 4) throw new Error('VAPID: chiave pubblica non valida');
  const jwk: JsonWebKey = {
    kty: 'EC',
    crv: 'P-256',
    d: vapid.privateKey,
    x: b64u(pub.slice(1, 33)),
    y: b64u(pub.slice(33, 65)),
    ext: true,
  };
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const body = b64u(enc.encode(JSON.stringify({ aud: audience, exp, sub: vapid.subject })));
  const sig = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${body}`)),
  );
  return `${head}.${body}.${b64u(sig)}`;
}

/** Cifra il payload (RFC 8291, aes128gcm), firma il JWT VAPID (RFC 8292) e fa la POST all'endpoint. */
export async function sendWebPush(
  sub: WebPushSubscription,
  payload: string,
  vapid: VapidKeys,
  opts: { ttl?: number; urgency?: 'very-low' | 'low' | 'normal' | 'high' } = {},
): Promise<Response> {
  const body = await encrypt(enc.encode(payload), unb64u(sub.keys.p256dh), unb64u(sub.keys.auth));
  const jwt = await vapidJwt(new URL(sub.endpoint).origin, vapid);
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/octet-stream',
      'content-encoding': 'aes128gcm',
      ttl: String(opts.ttl ?? 86400),
      urgency: opts.urgency ?? 'normal',
      authorization: `vapid t=${jwt}, k=${vapid.publicKey}`,
    },
    body,
  });
  // Il corpo della risposta (breve, utile nei messaggi d'errore: 404/410 = iscrizione scaduta) si legge subito,
  // così la connessione si libera anche se il chiamante guarda solo lo stato.
  const text = await res.text();
  return new Response(res.status === 204 || res.status === 205 || res.status === 304 ? null : text, {
    status: res.status,
    statusText: res.statusText,
    headers: res.headers,
  });
}
