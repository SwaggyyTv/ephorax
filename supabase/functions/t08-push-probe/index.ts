// Prototipo da buttare di T-08 punto 1 (TC-277): Web Push mandata da una Edge Function verso la PWA su iPhone.
// Solo su staging (deploy.yml non la pubblica in produzione) e solo con T08_PROBE=on. Si toglie con T-24 (push vere).
// GET  → { publicKey } (chiave VAPID pubblica per pushManager.subscribe)
// POST { subscription, id } → una push { title, body, url: /turni/{id} } verso quell'iscrizione; risponde con lo stato.
// Per non diventare un ripetitore di push qualunque: payload fisso, solo verso i servizi push noti, solo dall'origine
// della PWA di staging.
import { sendWebPush, type WebPushSubscription } from '../_shared/webpush.ts';

const ORIGIN = Deno.env.get('T08_PWA_ORIGIN') ?? 'https://ephorax-app-staging.k9pro.workers.dev';
const PUSH_HOSTS = [
  /^web\.push\.apple\.com$/,
  /^fcm\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/,
];
const cors = {
  'access-control-allow-origin': ORIGIN,
  'access-control-allow-methods': 'GET, POST',
  'access-control-allow-headers': 'content-type',
  vary: 'origin',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });

Deno.serve(async (req) => {
  if (Deno.env.get('T08_PROBE') !== 'on') return json({ error: 'off' }, 404);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const publicKey = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
  if (!publicKey || !privateKey) return json({ error: 'vapid' }, 500);
  if (req.method === 'GET') return json({ publicKey });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  if (req.headers.get('origin') !== ORIGIN) return json({ error: 'origin' }, 403);

  const { subscription, id } = (await req.json().catch(() => ({}))) as {
    subscription?: WebPushSubscription;
    id?: string;
  };
  const host = (() => {
    try {
      return new URL(subscription?.endpoint ?? '').hostname;
    } catch {
      return '';
    }
  })();
  if (!subscription?.keys?.p256dh || !subscription.keys.auth || !PUSH_HOSTS.some((r) => r.test(host)))
    return json({ error: 'subscription' }, 400);
  const turno = /^[A-Za-z0-9-]{1,40}$/.test(id ?? '') ? id : 'prova-t08';

  // la push parte dopo 20 s, così su iPhone si fa in tempo a chiudere l'app (TC-277: tocco con l'app chiusa)
  const job = (async () => {
    await new Promise((r) => setTimeout(r, 20000));
    const t0 = performance.now();
    const res = await sendWebPush(
      subscription,
      JSON.stringify({
        title: 'Ephorax',
        body: 'Prova push di T-08: tocca per aprire il turno',
        url: `/turni/${turno}`,
        tag: 't08',
      }),
      { publicKey, privateKey, subject: Deno.env.get('VAPID_SUBJECT') ?? 'mailto:noreply@k9pro.it' },
      { ttl: 600, urgency: 'high' },
    );
    console.log(
      `t08-push-probe: ${host} → ${res.status} in ${Math.round(performance.now() - t0)} ms ${(await res.text()).slice(0, 200)}`,
    );
  })();
  const rt = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime;
  if (rt) rt.waitUntil(job);
  else await job;
  return json({ queued: true, host, seconds: 20 }, 202);
});
