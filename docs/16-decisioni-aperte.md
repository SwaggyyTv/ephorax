# 16 · Decisioni aperte

Domande che il codice non può risolvere da solo. Finché una decisione è aperta, vale il **default** indicato e lo sviluppatore non inventa altro. Quando si decide, scrivi la risposta, la data e chi l'ha presa, e aggiorna il documento collegato.

| # | Domanda | Default fino alla decisione | Documento |
|---|---|---|---|
| D-23 | Per il commercialista: come archivio fiscale delle spese basta il PDF mensile (elenco + foto degli scontrini così come le salva l'app, JPEG 1600 px), senza i file delle foto? E le foto sono abbastanza leggibili? (Il 27/11 la riduzione a 1000 px è stata tolta: costava troppa CPU sul server, vedi `18` #54. Nel PDF ora c'è la stessa foto salvata.) | Finché non risponde, le foto originali si cancellano solo dopo la conferma dell'admin (R-78); prima del primo cancellamento va mostrato a lui un PDF di prova | 05 R-78, 15 |
| D-28 | `start_break`, `end_break`, `request_end` e `send_sos` non elencano `p_offline` in 07, ma la regola 8b vale per tutte le RPC della coda (3b). | **Confermata da Andrea il 28/11/2026**: tutte le RPC di 3b hanno `p_offline boolean default false`, con lo stesso significato di `punch_in`. Perché: senza il parametro la regola 8b non si può applicare e un rifiuto dalla coda annullerebbe registro e notifiche. | 07, 12 |
| D-29 | 07 dice che `push` e `archive-expense-report` controllano "un header segreto (`PUSH_WEBHOOK_SECRET`)" ma non il nome dell'header. | **Confermata da Andrea il 28/11/2026**: header `x-webhook-secret` con il valore di `PUSH_WEBHOOK_SECRET`, uguale per le due funzioni e per i trigger pg_net. Perché: serve un nome fisso per test e codice; nessun effetto per gli utenti. | 07, 02 |
| D-30 | I test della funzione `push` (TC-366) devono intercettare le chiamate a Expo Push, ma 07 non prevede un indirizzo configurabile. | **Confermata da Andrea il 28/11/2026**: variabile `EXPO_PUSH_URL` facoltativa, letta solo dalla funzione `push`; se manca vale `https://exp.host/--/api/v2/push/send`. In CI punta al servizio finto dei test. Perché: senza, il test manderebbe richieste vere a Expo. | 07, 02 |
| D-31 | 08 M-01b dice che senza codice l'app resta nella sezione operatore, ma non dice come si salta il codice né come si conferma; A-01 non dice come si legge il segreto del QR. | **Confermata da Andrea il 28/11/2026**: il campo del codice ha come etichetta il testo "Inserisci il codice a 6 cifre dell'app di autenticazione." e si conferma con Invio o con le 6 cifre; M-01b si chiude con **Chiudi** (testo già in i18n) e l'app resta nella sezione operatore; per l'admin senza `works_shifts` c'è solo **Esci**. Nel pannello il QR porta l'URI `otpauth://` in `data-otpauth` (serve anche per l'inserimento a mano). Perché: nessun testo nuovo, è il comportamento più semplice e si cambia senza toccare i dati. |
| D-32 | I flussi Maestro e la build Android hanno bisogno dell'identificativo del pacchetto Android, che docs non fissa. | **Confermata da Andrea il 28/11/2026**: `it.k9pro.ephorax` (dal sottodominio scelto in D-24). I flussi lo leggono da `MAESTRO_APP_ID`, quindi cambiarlo prima del primo rilascio vuol dire solo cambiare `app.config` e quella variabile. Dopo il primo APK installato non si cambia più (Android lo tratterebbe come un'altra app). |
| D-33 | R-11 dà un solo testo per `leave` ("Ferie approvate {dal} - {al}"), ma TC-244 per ferie di un giorno si aspetta "Ferie approvate Mer 25/11". | **Scelta durante lo sviluppo (T-05, 28/11/2026), da confermare da Andrea**: chiave in più `conflicts.leave_one_day` = "Ferie approvate {{from}}" quando inizio e fine coincidono; altrimenti il testo di R-11. | 05 R-11 |
| D-34 | La tabella degli errori di 07 ha in tre righe una nota tecnica tra parentesi ("(detail: …)"), che TC-251 vuole anche in `errors.<CODICE>`. | **Scelta durante lo sviluppo (T-05, 28/11/2026), da confermare da Andrea**: `it.json` copia il testo di 07 così com'è; le app mostrano il testo con `errorText(code)`, che toglie la parte "(detail: …)". | 07 Codici di errore |
| D-35 | 14 dice che T-05 mette in `it.json` "tutte le stringhe di 08, 09, 11 e gli errori di 07", ma le stringhe delle schermate servono solo quando la schermata esiste. | **Scelta durante lo sviluppo (T-05, 28/11/2026), da confermare da Andrea**: T-05 scrive errori (07), notifiche (11), avvisi (R-11) e stati del cane (R-80); le stringhe di ogni schermata di 08 e 09 si aggiungono, copiate da quei documenti, nel ticket che fa la schermata. | 14 T-05 |
| D-36 | 02 fissa wrangler 3, ma wrangler 3 porta 11 vulnerabilità alte (miniflare, undici, sharp) e `pnpm audit --audit-level high` del gate (TC-200) fallisce. | **Scelta durante lo sviluppo (T-06, 28/11/2026), da confermare da Andrea**: wrangler 4 (stesso Worker di soli asset, stessa configurazione `wrangler.jsonc`), nessuna vulnerabilità alta. | 02 Stack |
| D-37 | M-00 per Android vuole "Scarica per Android" con il link dell'APK e i passi per permettere l'installazione, ma il link non è ancora pubblicato e 08 non dà il testo dei passi. | **Scelta durante lo sviluppo (T-06, 28/11/2026), da confermare da Andrea**: il link viene da `EXPO_PUBLIC_APK_URL` (vuoto finché Andrea non lo pubblica); i passi si aggiungono quando 08 ne darà il testo. | 08 M-00 |
| D-38 | A-01 vuole la configurazione MFA "con QR code" ma non dà testi per il QR né dice cosa succede con un codice sbagliato. | **Scelta durante lo sviluppo (T-07, 29/11/2026), da confermare da Andrea**: QR con testo alternativo "QR code" e sotto il segreto in chiaro (per chi lo inserisce a mano), poi il campo con il testo di M-01b e Invio per confermare (D-31). Codice sbagliato: il campo si svuota e si segna come non valido, senza un messaggio (docs non ne dà uno). | 0 |
| D-39 | 15 vuole una CSP che permetta "solo il proprio indirizzo e Supabase" (`https://<progetto>.supabase.co`), ma staging e produzione sono due progetti diversi con lo stesso `_headers`, e la prova locale usa `http://127.0.0.1:54321`. | **Scelta durante lo sviluppo (T-07, 29/11/2026), da confermare da Andrea**: `connect-src` con `https://*.supabase.co` e `wss://*.supabase.co`; nella build locale e in CI `scripts/csp-local.mjs` aggiunge l'indirizzo di Supabase locale al `_headers` copiato nel build (mai a quello dei siti pubblicati, che usano *.supabase.co). | 0 |

## Decisioni prese

Risposte di Andrea del 27/11/2026 (Parte A dello sviluppo, `sviluppo/RISPOSTE.md`):
- **D-24, sottodominio Cloudflare**: `k9pro`. Indirizzi: `ephorax-app.k9pro.workers.dev`, `ephorax-admin.k9pro.workers.dev`, staging `ephorax-app-staging.k9pro.workers.dev`, `ephorax-admin-staging.k9pro.workers.dev`.
- **D-25 Mappe**: confermato il default. Telefono: schema SVG del raggio e **Apri in Mappe**. Pannello: Leaflet con le tile di OpenStreetMap.
- **D-26 Pannello statico**: confermato il default (Next.js `output: 'export'`).
- **D-27 Email di sistema**: confermato il default, SMTP con la casella `noreply@k9pro.it` di Aruba.

Risposte di Andrea del 26/11/2026:
- **D-02 iPhone**: primo rilascio gratuito come **PWA** (app installata dal sito, senza App Store né account Apple Developer), costruita dallo **stesso codice Expo** con l'export web. Android resta APK nativo (D-03). Vedi `02` (Target), `08` M-00, `12`. Si passa all'app nativa su iPhone (account Developer, 99 $ l'anno) quando servono SOS con allarme anche in silenzioso o se le notifiche web non bastano.
- **D-22 Hosting del pannello e della PWA** (deciso da Andrea il 27/11/2026): Cloudflare (gratis anche per uso commerciale). Next.js gira su Cloudflare **Workers** (non Pages) con l'adattatore OpenNext `@opennextjs/cloudflare`; la PWA è statica (export web di Expo) su Cloudflare. Piano Free: 100.000 richieste al giorno, 10 ms di CPU per richiesta; se non basta, Workers Paid a 5 $ al mese. Indirizzi iniziali `*.workers.dev`, così il DNS di k9pro.it resta su Aruba con sito e mail. Si passa a Vercel solo se servirà. Fonti: developers.cloudflare.com/workers/platform/pricing, opennext.js.org/cloudflare.
  Nota della seconda revisione (27/11/2026): la scelta di Cloudflare resta. Il **come** cambia con D-26 (pannello statico, OpenNext non serve più) e l'indirizzo è fissato da D-24 (qui sotto), perché un dominio personalizzato non si aggiunge dopo con un CNAME su Aruba e cambiare l'indirizzo della PWA obbliga a reinstallarla.
- **D-24 Indirizzo della PWA e del pannello** (deciso da Andrea il 27/11/2026): `*.workers.dev` per sempre. PWA su `ephorax-app.<account>.workers.dev`, pannello su `ephorax-admin.<account>.workers.dev`, staging con `-staging` (`02`, Ambienti). È gratis e il DNS di k9pro.it resta su Aruba con sito e mail. Il sottodominio dell'account Cloudflare (`<account>`: meglio il nome dell'azienda, es. `k9pro` se libero) si sceglie prima del primo deploy (T-07) e poi non si cambia più. Lo stesso vale per i nomi dei Worker di produzione: fanno parte dell'indirizzo, e cambiarli obbliga ogni iPhone a reinstallare la PWA. Un dominio personalizzato resterebbe possibile solo con il DNS su Cloudflare e con la stessa reinstallazione.
- **D-17**: nessuno decide su sé stesso se esiste un altro admin attivo; se c'è un solo admin decide lui, segnato "su sé stesso" nel registro. Confermato.
- **D-03 Android**: APK diretto (niente Google Play per ora). Build con EAS (`buildType: apk`), link di download per gli operatori. Gli operatori devono permettere l'installazione da origini sconosciute.
- **D-04 Spese e scontrini** (aggiornata da Andrea il 27/11/2026, per restare su Supabase Free): le righe delle spese e le note restano nel database. Per ogni nota approvata si genera un **PDF archivio** (elenco delle spese + foto degli scontrini), che un admin scarica e conserva fuori da Supabase; dopo la sua conferma esplicita le foto originali di quella nota si cancellano dallo storage. Un banner avvisa gli admin quando lo spazio sta per finire. Regole in R-78, R-79; backup di database e file in `02` (Rilascio) e `15`. Da verificare col commercialista: D-23.
- **D-05 Geolocalizzazione dei dipendenti**: già verificata, tutto in regola. Nessun blocco per la produzione.
- **D-06**: promemoria 4 ore dopo la fine presunta, confermato.
- **D-07 Cane personale**: confermato che blocca il cambio turno. In più: un cane con un proprietario non ha altri conduttori (vedi R-81).
- **D-09 Fine turno non confermata**: non passa agli admin in automatico e non blocca niente; finché è in attesa, il sistema ripete la notifica `end_requested` al TL e agli admin ogni 30 minuti (`end_request_reminder_minutes`, R-30).
- **D-10**: spese senza turno attivo solo sui progetti dei propri turni degli ultimi 31 giorni, confermato.
- **D-11**: limite 5.000 € per spesa, confermato.
- **D-08 Ruolo planner (operation manager)** (deciso da Andrea il 27/11/2026): tolto. Restano solo admin e operatori; il team leader resta un ruolo per turno, con i privilegi solo su quel turno.
- **D-12**: MFA solo per gli admin, confermato.
- **D-13 Inglese**: non serve dal primo rilascio. Si scrive solo `it.json`; tutti i testi passano comunque da i18n, così l'inglese si aggiunge dopo senza toccare il codice.
- **D-14**: il report del servizio non va al cliente, confermato.
- **D-16**: annullare ferie già approvate solo tramite il coordinatore, confermato il default.
- **D-18**: entrata offline prima dell'apertura del servizio, confermato il default (R-21).
- **D-19**: chat di progetto fino a 30 giorni dopo l'ultimo turno, confermato.
- **D-20**: SOS su iPhone, si chiede ad Apple l'entitlement Critical Alerts, confermato. Con la PWA (D-02) non è possibile: vale quando ci sarà l'app nativa su iPhone.
- **D-21 Ore lavorate**: conservate 18 mesi, poi cancellate dal job (R-95). Va bene a Andrea.

- **D-15 Nota spese inviata a metà mese** (deciso da Andrea il 26/11/2026): la nota si invia solo dall'ultimo giorno del mese, così non si blocca quando restano spese da fare. Dettagli in `05` R-74, `08` M-13, `13` TC-97.
- **Revisione dell'architettura del 26/11/2026**: elenco dei problemi trovati e delle modifiche in `17-revisione-architettura.md`. Le decisioni D-16…D-21 sono nate lì: valgono i default finché non si decide.
- **Seconda revisione del 27/11/2026**: `18-seconda-revisione.md`. Le decisioni D-24…D-27 sono nate lì: D-24 è decisa (sopra); per D-25…D-27 valgono i default, già scritti nei documenti.

- **D-01 Stack** (confermato il 26/11/2026): Expo (React Native) per l'app iPhone e Android, Next.js per il pannello admin, Supabase in regione UE come backend. Sostituisce l'idea iniziale della web app installabile. Aggiornato con D-02: su iPhone, per il primo rilascio, lo stesso codice Expo gira come PWA. Dettagli in `02-stack-e-architettura.md`.

Tutte quelle della sezione "Decisioni confermate" del blueprint, più quelle emerse col mockup:

- Il sistema avvisa nei conflitti e non blocca; le forzature vanno nel registro.
- Il cambio turno si applica da solo se i due concordano e il subentrante ha i requisiti.
- Il team leader apre il servizio con la sua prima timbratura; gli altri timbrano dopo.
- La fine turno dell'operatore va confermata dal team leader.
- Il team leader a fine turno trasferisce il ruolo oppure chiude il servizio per tutti (con deselezione).
- Fine turno e fine servizio producono un report (ore lavorate, pause, spese; il servizio anche le note del TL).
- Il TL corregge solo l'errore: "Era sul punto" oppure solo l'ora di arrivo reale.
- La spesa durante un turno attivo (anche in pausa) si collega da sola al turno. Lo scontrino è obbligatorio.
- Con un turno attivo l'app si apre su Timbra, con il pulsante SOS.
- Possono esserci più admin, e un admin può essere anche operatore (selettore Sezione in Altro).
- Il pannello desktop è solo per gli admin. Operatori e TL usano solo il telefono.
- Nota spese mensile, con solleciti manuali e automatici.
- Dal Report, aprendo un operatore, il tasto indietro torna al Report.
- Stile: minimal Apple, bianco e grigi caldi, nero come accento, colore solo per gli stati.
