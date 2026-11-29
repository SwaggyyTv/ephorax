// Prototipo da buttare di T-08 punto 1 (TC-277): iscrizione Web Push dalla PWA installata e push di ritorno
// dalla Edge Function t08-push-probe. __FN_URL__ lo sostituisce deploy.yml con l'indirizzo della funzione di staging.
(function () {
  var FN = '__FN_URL__';
  var log = document.getElementById('log');
  var stato = document.getElementById('stato');
  function say(s) {
    log.textContent += s + '\n';
  }
  function key(b64) {
    var s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4));
    var a = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return a;
  }
  say(
    'modalità app installata: ' +
      (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true),
  );
  say('push supportate: ' + ('PushManager' in window && 'serviceWorker' in navigator));
  document.getElementById('attiva').addEventListener('click', async function () {
    try {
      var perm = await Notification.requestPermission();
      say('permesso: ' + perm);
      if (perm !== 'granted') return;
      var reg = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      var pk = (await (await fetch(FN)).json()).publicKey;
      var sub =
        (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key(pk) }));
      say('iscrizione: ' + new URL(sub.endpoint).hostname);
      var r = await fetch(FN, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ subscription: sub.toJSON(), id: 'prova-t08' }),
      });
      say('richiesta: ' + JSON.stringify(await r.json()));
      stato.textContent =
        'La push parte tra 20 secondi: chiudi subito l’app (scorri via dal multitasking) e aspettala.';
    } catch (e) {
      say('errore: ' + (e && e.message ? e.message : e));
    }
  });
})();
