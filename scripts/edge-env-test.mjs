// Scrive supabase/functions/.env.test per `supabase functions serve` e per i test Deno (solo CI e sviluppo locale).
// Valori di prova generati ogni volta: nessun segreto vero, file escluso da git (.env.*).
// VAPID: coppia P-256 nuova; servizi push finti raggiunti dal container delle funzioni via host.docker.internal.
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const pubJwk = publicKey.export({ format: 'jwk' });
const privJwk = privateKey.export({ format: 'jwk' });
const b64u = (b) => Buffer.from(b).toString('base64url');
const raw = Buffer.concat([Buffer.from([4]), Buffer.from(pubJwk.x, 'base64url'), Buffer.from(pubJwk.y, 'base64url')]);

const FAKE = process.env.FAKE_PUSH_PORT ?? '8787';
const env = {
  PUSH_WEBHOOK_SECRET: b64u(randomBytes(24)),
  VAPID_PUBLIC_KEY: b64u(raw),
  VAPID_PRIVATE_KEY: privJwk.d,
  VAPID_SUBJECT: 'mailto:test@example.invalid',
  EXPO_ACCESS_TOKEN: 'test-expo-token',
  // solo test: in produzione la funzione usa l'indirizzo di Expo (D-30)
  EXPO_PUSH_URL: `http://host.docker.internal:${FAKE}/expo`,
  NEXT_PUBLIC_APP_URL: 'http://localhost:8081',
  NEXT_PUBLIC_ADMIN_URL: 'http://localhost:3000',
  // D-69 S-9: valori finti; i test della diretta usano un SFU finto, mai Cloudflare (D-75)
  CF_REALTIME_APP_ID: 'test-app',
  CF_REALTIME_TOKEN: b64u(randomBytes(24)),
  CF_REALTIME_API: `http://host.docker.internal:${FAKE}/sfu`,
};
writeFileSync(
  'supabase/functions/.env.test',
  Object.entries(env)
    .map(([k, v]) => `${k}=${v}`)
    .join('\n') + '\n',
);
console.log('supabase/functions/.env.test scritto');
