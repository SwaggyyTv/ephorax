/* global http, json, output, CTL, P, METHOD */
// Chiamata al server di controllo dei test (scripts/e2e-control.mjs). Variabili: CTL, P (percorso), METHOD.
// Maestro vuole un corpo per le POST: si manda '{}' (il server legge solo i parametri dell'indirizzo).
const m = typeof METHOD === 'undefined' ? 'POST' : METHOD;
const res = http.request(CTL + encodeURI(P), m === 'POST' ? { method: m, body: '{}', headers: { 'Content-Type': 'application/json' } } : { method: m });
if (res.status !== 200) throw new Error('controllo e2e ' + P + ': ' + res.status + ' ' + res.body);
output.ctl = json(res.body);
