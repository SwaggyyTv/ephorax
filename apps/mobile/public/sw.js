// Service worker della PWA (02 Target iPhone; 11 push sulla PWA). Ha una versione: alla nuova versione
// la PWA si aggiorna al riavvio successivo (02 Rilascio). La cache per l'offline arriva con T-17.
const VERSION = '0.0.0-t06';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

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
      for (const c of list) {
        if ('focus' in c) {
          if ('navigate' in c && c.url !== url) c.navigate(url);
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
