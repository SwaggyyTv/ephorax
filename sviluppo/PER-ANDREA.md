# Per Andrea

Cose che posso fare solo con te: accessi da darmi come secret e prove su telefoni e servizi veri.
Le password e le chiavi non vanno mai in chat: salvale come secret su GitHub (Settings → Secrets and variables → Actions) e dimmi solo il nome.

## Accessi che servono (quando arriviamo al ticket)

| Ticket | Cosa | Secret (nome) | Test che lo usano |
|---|---|---|---|
| T-07, T-08 | Cloudflare: token per pubblicare i Worker di staging e di prova | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | TC-273, TC-279 |
| T-07 | Supabase di staging | `SUPABASE_STAGING_URL`, `SUPABASE_STAGING_ANON_KEY`, `SUPABASE_STAGING_SERVICE_ROLE_KEY`, `SUPABASE_ACCESS_TOKEN` | TC-273, TC-281, TC-405 |
| T-07 | Un admin di prova su staging (email tua o che mi dai tu) | `STAGING_ADMIN_EMAIL`, `STAGING_ADMIN_PASSWORD`, `STAGING_ADMIN_TOTP` (il segreto del QR, non il codice) | TC-273 |
| T-08 | Indirizzo del Worker di prova del pannello | `ADMIN_WORKERS_TEST_URL` (variabile, non segreta) | TC-279 |
| T-08 | SMTP Aruba | `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD` | TC-280, MAN-07 |
| T-08, T-24 | Firebase (FCM) ed Expo/EAS | `EXPO_TOKEN`, file `google-services.json` come secret `GOOGLE_SERVICES_JSON` | TC-278, TC-374, MAN-10 |
| T-08, T-31b | Cloudflare R2 per i backup e chiave age | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `AGE_PUBLIC_KEY` (la privata resta stampata da te) | TC-281, TC-405, MAN-12 |

Nessuno di questi test entra nel gate finché l'accesso non c'è: girano solo in `test:all`.

## Prove sui dispositivi

Ognuna con: cosa preparo io, cosa fai tu, cosa deve succedere. Le faccio partire io quando il ticket è pronto e ti scrivo quando tocca a te.

| Caso | Ticket | Dispositivo | Cosa fai | Cosa deve succedere |
|---|---|---|---|---|
| TC-277 | T-08 | iPhone vero (iOS 16.4+) | apri la PWA di prova da Safari, Aggiungi alla schermata Home, apri dall'icona, dai il permesso notifiche; ti mando una push di prova; la tocchi con l'app chiusa | arriva la notifica; il tocco apre `/turni/{id}` nella PWA |
| TC-278 | T-08 | Android vero | installi l'APK di prova dal link che ti mando; dai il permesso notifiche; ti mando una push | arriva con l'app chiusa (Expo + FCM) |
| TC-280 | T-08 | casella Gmail e Outlook tue | ti mando un invito e un reset password | arrivano in Posta in arrivo, non nello spam; i link aprono l'ambiente giusto |
| TC-374 | T-24 | Android e iPhone | con l'app chiusa ricevi una notifica per ogni tipo di 11 (te le mando io in staging) | ognuna arriva e il tocco apre la schermata del suo link |
| TC-419 | T-36 | i tuoi telefoni, produzione | dopo il tuo sì al rilascio: APK dal link, PWA dalla Home, entri come admin, invito a una Gmail, controlli il primo backup su R2 | tutto funziona in produzione; nessun dato reale prima del tuo sì |
| MAN-01 | T-34 | iPhone (iOS 16.4+) | installazione, permesso notifiche, SOS, conferma di fine e apertura del servizio con app chiusa, Timbra in modalità aereo e poi rete, foto dello scontrino dalla fotocamera | notifiche ricevute; la coda si svuota quando riapri l'app con la rete; la foto si carica |
| MAN-02 | T-34 | iPhone SE, iPhone con notch, con Dynamic Island, Android con foro e con tasti | apri Timbra, Servizio, Spese | niente sotto notch, isola o barre |
| MAN-03 | T-34 | un telefono | tema scuro di sistema, apri tutte le schermate | nessuno sfondo bianco fisso, testi leggibili |
| MAN-04 | T-34 | un telefono | testo di sistema al massimo | nessun testo tagliato su Timbra, Servizio, Nuova spesa |
| MAN-05 | T-34 | iPhone e Android | VoiceOver e TalkBack su Timbra: entra, pausa, riprendi, fine turno | tutto usabile solo con lo screen reader |
| MAN-06 | T-34 | computer | pannello di staging su Chrome, Edge, Safari a 1280 e 1920 px | tutte le pagine si leggono, niente si sovrappone |
| MAN-07 | T-34 | Gmail e Outlook | come TC-280, da staging | non nello spam, link all'ambiente giusto |
| MAN-08 | T-34 | iPhone degli operatori | installano la PWA solo da `ephorax-app.k9pro.workers.dev` | nessun altro indirizzo |
| MAN-09 | T-34 | iPhone | tocchi una notifica con la PWA chiusa; apri un indirizzo interno incollato in Safari | apre la schermata giusta; nessun 404 |
| MAN-10 | T-34 | Android | push con l'app chiusa (FCM su EAS) | arriva |
| MAN-11 | T-34 | computer | `curl -I` su pannello e PWA di staging; apri Impostazioni → Progetti | intestazioni di 15 presenti, console senza errori CSP, mappa visibile |
| MAN-12 | T-34 | computer | con la chiave age stampata, ripristino completo di prova (database e file da R2) su un progetto vuoto | stessi conteggi e stessi file |
| MAN-13 | T-34 | Android pulito | installi l'APK dal link con "origini sconosciute"; poi alzo `min_android_version` | installazione riuscita; poi foglio "C'è una nuova versione di Ephorax" che non si chiude |

## Backup (TC-281, TC-405)

Girano nel workflow `backup.yml` (T-31b) contro staging, appena ci sono i secret di R2 e di Supabase staging. Non toccano la produzione.
