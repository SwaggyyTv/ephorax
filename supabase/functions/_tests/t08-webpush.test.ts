// T-08 punto 1: Web Push con VAPID nel runtime Deno (02 Notifiche push). TC-275
// Servizio push finto in memoria: verifica la firma VAPID (RFC 8292) e decifra il payload aes128gcm (RFC 8291)
// con le chiavi del client di prova. Se decifra, la cifratura è giusta.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { sendWebPush } from '../_shared/webpush.ts';

const enc = new TextEncoder();
const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s: string): Bytes => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));
type Bytes = Uint8Array<ArrayBuffer>;
const cat = (...a: Uint8Array[]): Bytes => {
  const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0));
  let o = 0;
  for (const x of a) (out.set(x, o), (o += x.length));
  return out;
};

async function hkdf(salt: Bytes, ikm: Bytes, info: Bytes, len: number) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, len * 8));
}

/** Decifra un corpo aes128gcm (RFC 8188 + 8291) con la chiave privata del client. */
async function decrypt(body: Bytes, client: CryptoKeyPair, auth: Bytes): Promise<string> {
  const salt = body.slice(0, 16);
  const idlen = body[20]!;
  const serverPub = body.slice(21, 21 + idlen);
  const ct = body.slice(21 + idlen);
  const clientPub = new Uint8Array(await crypto.subtle.exportKey('raw', client.publicKey));
  const sp = await crypto.subtle.importKey('raw', serverPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: sp }, client.privateKey, 256));
  const ikm = await hkdf(auth, shared, cat(enc.encode('WebPush: info\0'), clientPub, serverPub), 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const k = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, k, ct));
  let end = plain.length - 1;
  while (plain[end] === 0) end--; // padding: delimitatore 0x02 poi zeri
  assertEquals(plain[end], 2, 'delimitatore dell\'ultimo record');
  return new TextDecoder().decode(plain.slice(0, end));
}

/** Verifica il JWT VAPID ES256 contro la chiave pubblica dell'header k=. */
async function verifyVapid(header: string, audience: string) {
  const m = header.match(/^vapid t=([^,]+),\s*k=(.+)$/);
  assert(m, `Authorization: ${header}`);
  const [h, p, s] = m[1]!.split('.');
  const pub = await crypto.subtle.importKey('raw', unb64u(m[2]!), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, unb64u(s!), enc.encode(`${h}.${p}`));
  assert(ok, 'firma VAPID valida');
  const claims = JSON.parse(new TextDecoder().decode(unb64u(p!))) as { aud: string; exp: number; sub: string };
  assertEquals(claims.aud, audience);
  assert(claims.exp > Date.now() / 1000 && claims.exp <= Date.now() / 1000 + 24 * 3600, 'exp entro 24 ore');
  assert(/^(mailto:|https:)/.test(claims.sub));
  return m[2]!;
}

Deno.test('TC-275 [T-08] Web Push firmato VAPID e cifrato aes128gcm, accettato dal servizio finto', async () => {
  // chiavi VAPID di prova
  const vk = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const vjwk = await crypto.subtle.exportKey('jwk', vk.privateKey);
  const vpub = new Uint8Array(await crypto.subtle.exportKey('raw', vk.publicKey));
  const vapid = { publicKey: b64u(vpub), privateKey: vjwk.d!, subject: 'mailto:test@example.invalid' };
  // client (browser) di prova
  const client = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const keys = { p256dh: b64u(new Uint8Array(await crypto.subtle.exportKey('raw', client.publicKey))), auth: b64u(auth) };

  let got: { headers: Headers; body: Bytes } | null = null;
  const server = Deno.serve({ port: 0, onListen: () => {} }, async (req) => {
    got = { headers: req.headers, body: new Uint8Array(await req.arrayBuffer()) };
    return new Response(null, { status: 201 });
  });
  const origin = `http://127.0.0.1:${server.addr.port}`;
  try {
    const payload = JSON.stringify({ title: 'Nuovo turno', body: 'VIP-A, Ven 27/11 07:30', data: { url: 'https://ephorax-app.k9pro.workers.dev/turni/1' } });
    const res = await sendWebPush({ endpoint: `${origin}/push/abc`, keys }, payload, vapid, { ttl: 3600, urgency: 'high' });
    assertEquals(res.status, 201);
    assert(got, 'richiesta arrivata al servizio finto');
    const g = got as { headers: Headers; body: Bytes };
    assertEquals(g.headers.get('content-encoding'), 'aes128gcm');
    assertEquals(g.headers.get('ttl'), '3600');
    assertEquals(g.headers.get('urgency'), 'high');
    assertEquals(await verifyVapid(g.headers.get('authorization') ?? '', origin), vapid.publicKey);
    assertEquals(await decrypt(g.body, client, auth), payload);
  } finally {
    await server.shutdown();
  }
});
