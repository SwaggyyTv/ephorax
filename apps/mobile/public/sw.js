// Service worker della PWA (02 Target iPhone; 11 push sulla PWA). Ha una versione: alla nuova versione
// la PWA si aggiorna al riavvio successivo (02 Rilascio). T-17 (12): l'app si apre offline. All'installazione si salvano
// la pagina e i file che la pagina carica; poi i file dell'app (stessa origine) si salvano quando passano: le pagine
// prima dalla rete e, senza rete, dalla cache (app a pagina singola: ogni indirizzo apre la stessa pagina); i file con
// l'impronta nel nome (/_expo/static) prima dalla cache. Le chiamate a Supabase (altra origine) non passano di qui.
const VERSION = '0.0.0-t17';
// riempito da scripts/sw-assets.mjs alla build (tutti i file dell'app)
const ASSETS = [];
// nome della cache legato ai file della build: una build nuova lascia la cache vecchia, che activate cancella
const CACHE = `ephorax-${VERSION}-${[...ASSETS.join('|')].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7).toString(36)}`;

async function precache() {
  const cache = await caches.open(CACHE);
  const res = await fetch('/', { cache: 'no-store' });
  if (!res.ok) return;
  const html = await res.clone().text();
  await cache.put('/', res);
  const urls = [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1]);
  await Promise.all([...new Set([...urls, ...ASSETS])].map((u) => cache.add(u).catch(() => undefined)));
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(precache().catch(() => undefined));
});
self.addEventListener('activate', (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('ephorax-') && k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  ),
);

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put('/', res.clone()));
          return res;
        })
        .catch(() => caches.match('/').then((r) => r || Response.error())),
    );
    return;
  }
  if (url.pathname.startsWith('/_expo/static/')) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
            return res;
          }),
      ),
    );
    return;
  }
  // il resto (tokens.css, icone, manifest): dalla rete, e senza rete dalla cache
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
        return res;
      })
      .catch(() => caches.match(req).then((r) => r || Response.error())),
  );
});

// Web Push (11): il payload è { title, body, url } scritto dalla funzione push
self.addEventListener('push', (event) => {
  let data;
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'Ephorax', body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Ephorax', {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: data.tag,
      silent: data.silent === true, // D-59: riepilogo delle scadenze senza suono
      data: { url: data.url || '/', version: VERSION },
    }),
  );
});

// Tocco sulla notifica: porta in primo piano la PWA già aperta, altrimenti la apre sul link (11)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const c = list.find((w) => 'navigate' in w);
      if (!c) return self.clients.openWindow(url);
      // prima l'indirizzo, poi il primo piano: focus può essere negato (nessun gesto dell'utente) e non deve fermare la navigazione
      return (c.url === url ? Promise.resolve(c) : c.navigate(url))
        .then((w) => (w || c).focus().catch(() => w || c))
        .catch(() => self.clients.openWindow(url));
    }),
  );
});
