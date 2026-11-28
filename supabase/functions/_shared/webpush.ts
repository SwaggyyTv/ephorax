// T-08 punto 1: Web Push con VAPID nel runtime Deno (02 Notifiche push). Stub della Parte B.
export interface WebPushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string }; // base64url
}

export interface VapidKeys {
  publicKey: string; // base64url, punto non compresso P-256 (65 byte)
  privateKey: string; // base64url, scalare d (32 byte)
  subject: string; // mailto: o https:
}

/** Cifra il payload (RFC 8291, aes128gcm), firma il JWT VAPID (RFC 8292) e fa la POST all'endpoint. */
export function sendWebPush(
  _sub: WebPushSubscription,
  _payload: string,
  _vapid: VapidKeys,
  _opts?: { ttl?: number; urgency?: 'very-low' | 'low' | 'normal' | 'high' },
): Promise<Response> {
  throw new Error('non implementato: sendWebPush');
}
