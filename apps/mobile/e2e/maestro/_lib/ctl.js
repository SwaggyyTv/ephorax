/* global http, json, output, CTL, P, METHOD */
// Chiamata al server di controllo dei test (scripts/e2e-control.mjs). Variabili: CTL, P (percorso), METHOD.
const res = http.request(CTL + encodeURI(P), { method: typeof METHOD === 'undefined' ? 'POST' : METHOD });
if (res.status !== 200) throw new Error('controllo e2e ' + P + ': ' + res.status + ' ' + res.body);
output.ctl = json(res.body);
