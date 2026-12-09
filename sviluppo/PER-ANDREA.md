# Per Andrea

Cose che posso fare solo con te: accessi da darmi come secret e prove su telefoni e servizi veri.
Le password e le chiavi non vanno mai in chat: salvale come secret su GitHub (Settings → Secrets and variables → Actions) e dimmi solo il nome.

## Accessi che servono (quando arriviamo al ticket)

| Ticket | Cosa | Secret (nome) | Test che lo usano |
|---|---|---|---|
| T-07, T-08 | Cloudflare: token per pubblicare i Worker di staging e di prova | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | TC-273, TC-279 |
| T-07 | Supabase di staging | `SUPABASE_STAGING_URL`, `SUPABASE_STAGING_ANON_KEY`, `SUPABASE_STAGING_SERVICE_ROLE_KEY`, `SUPABASE_STAGING_DB_PASSWORD`, `SUPABASE_ACCESS_TOKEN`; dal T-31b anche `SUPABASE_STAGING_DB_URL` (stringa del Session pooler, Project Settings → Database → Connect → Session pooler, con la password) e per la produzione `SUPABASE_PROD_DB_URL` (D-63) | TC-273, TC-281, TC-405 |
| T-07 | Un admin di prova su staging (email tua o che mi dai tu) | `STAGING_ADMIN_EMAIL`, `STAGING_ADMIN_PASSWORD`, `STAGING_ADMIN_TOTP` (il segreto del QR, non il codice) | TC-273 |
| T-08 | ~~Indirizzo del Worker di prova del pannello~~: si usa quello di staging, niente da fare | — | TC-279 |
| T-08 | SMTP Aruba | `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD` | TC-280, MAN-07 |
| T-08, T-24 | Firebase (FCM) ed Expo/EAS | `EXPO_TOKEN`, file `google-services.json` come secret `GOOGLE_SERVICES_JSON` | TC-278, TC-374, MAN-10 |
| T-08, T-31b | Cloudflare R2 per i backup e chiave age | permesso R2 nel token `CLOUDFLARE_API_TOKEN`; variabili `R2_STAGING_BACKUP_BUCKET`, `R2_BACKUP_BUCKET`; secret `AGE_RECIPIENT` (chiave pubblica di produzione, la privata resta stampata da te). La coppia di chiavi di staging l'ho già creata io | TC-281, TC-405, MAN-12 |
| T-33 S-9 (D-75) | Cloudflare Realtime SFU (app `ephorax-sos`, già creata l'08/12): App ID e token dell'app da `%USERPROFILE%\.ephorax-secrets` come secret di GitHub Actions; il deploy li passa alla Edge Function `sos-live` con `supabase secrets set` (mai ai telefoni) | `CF_REALTIME_APP_ID`, `CF_REALTIME_TOKEN` | TC-452, TC-453 |

Nessuno di questi test entra nel gate finché l'accesso non c'è: girano solo in `test:all`.

## Passo per passo: staging (T-07) — fatto il 29/11

Staging è configurato e online (Supabase `ephorax-staging`, sottodominio Cloudflare `k9pro`). Per la produzione serve un altro progetto Supabase in un'altra organizzazione: BRNDStudio ha già 2 progetti, il massimo del piano Free.

**Produzione, 08/12:** Andrea ha scelto di mettere in pausa il progetto `K9 Pro` (BRNDStudio; si riattiva entro un anno da Settings), perché il piano Free conta 2 progetti attivi per persona su tutte le organizzazioni. Creato `ephorax-prod` nell'organizzazione Free `K9pro`, regione eu-central-1 (D-41), vuoto. Password del DB, chiave anon, chiavi VAPID e segreto del webhook di produzione sono generati e stanno solo in `%USERPROFILE%\.ephorax-secrets` sul PC di Andrea. Il token d'accesso Supabase locale (30 giorni, organizzazioni BRNDStudio e K9pro) sta nello stesso posto. Cloudflare Realtime è attivo (app SFU `ephorax-sos`, 1.000 GB al mese gratis, poi 0,05 $/GB) con App ID e token nella stessa cartella, per S-9.

Il workflow `deploy.yml` è pronto: a ogni merge su `main` pubblica migrazioni, pannello e PWA su **staging** e prova TC-273. Finché i secret mancano si salta da solo con un avviso. La produzione parte solo con un tag `v*`, che creo solo dopo il tuo sì.

Ogni secret si salva in GitHub: repository **SwaggyyTv/ephorax** → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**. Nome esattamente come scritto qui, valore incollato lì (mai in chat).

**Email di invito e reset (D-76, 08/12):** partono da Resend (dominio k9pro.it già verificato). Staging: mittente `ephorax-test@k9pro.it`, chiave Resend `ephorax-staging` messa da Andrea in Supabase → Authentication → Emails → SMTP Settings (host `smtp.resend.com`, porta 465, utente `resend`). Al rilascio, lo stesso su `ephorax-prod` con mittente `noreply@k9pro.it`, nome `Ephorax` e una chiave Resend nuova `ephorax-prod`: compilo io i campi su Chrome, Andrea crea la chiave e la incolla nel campo Password. Testi, indirizzi e password minima li applica il deploy (`scripts/auth-config.mjs`).

### 1. Cloudflare (piano Free)
1. Entra su dash.cloudflare.com (o crea l'account) e apri **Workers & Pages**.
2. Se te lo chiede, scegli il sottodominio **`k9pro`** (D-24): gli indirizzi saranno `*.k9pro.workers.dev`. Si sceglie una volta sola.
3. Copia l'**Account ID** (colonna a destra in Workers & Pages, oppure nell'indirizzo della pagina) → secret `CLOUDFLARE_ACCOUNT_ID`.
4. In alto a destra: profilo → **My Profile** → **API Tokens** → **Create Token** → modello **Edit Cloudflare Workers** → in *Account Resources* scegli il tuo account, in *Zone Resources* "All zones" va bene (non usiamo il DNS) → **Create Token**. Copia il token → secret `CLOUDFLARE_API_TOKEN`.
5. Non serve altro: i Worker `ephorax-admin-staging` e `ephorax-app-staging` li crea il primo deploy. Il DNS di k9pro.it resta su Aruba e non si tocca.

### 2. Supabase staging (piano Free)
1. Su supabase.com/dashboard → **New project**: nome **`ephorax-staging`**, regione **Frankfurt (eu-central-1)**, una password del database lunga (salvala nel tuo gestore di password).
2. Quella password → secret `SUPABASE_STAGING_DB_PASSWORD`.
3. **Project Settings → API**: *Project URL* (`https://….supabase.co`) → `SUPABASE_STAGING_URL`; chiave **anon / publishable** → `SUPABASE_STAGING_ANON_KEY`; chiave **service_role / secret** → `SUPABASE_STAGING_SERVICE_ROLE_KEY`.
4. Token personale: in alto a destra → **Account → Access Tokens** → **Generate new token** (nome "ephorax-ci") → `SUPABASE_ACCESS_TOKEN`.
5. **Authentication → URL Configuration**: *Site URL* `https://ephorax-admin-staging.k9pro.workers.dev`; in *Redirect URLs* aggiungi `https://ephorax-admin-staging.k9pro.workers.dev/**` e `https://ephorax-app-staging.k9pro.workers.dev/**`.
6. **Authentication → Sign In / Providers → Email**: lascia attivo il login con email e password; disattiva **"Allow new users to sign up"** (gli utenti li crea solo l'admin, con gli inviti).
7. **Authentication → Multi-Factor**: controlla che **TOTP** sia attivo (lo è di default).

### 3. Admin di prova su staging (per TC-273)
1. Scegli un'email tua per l'admin di prova e una password nuova (almeno 10 caratteri): secret `STAGING_ADMIN_EMAIL` e `STAGING_ADMIN_PASSWORD`.
2. Dimmi "fatto": lancio io il deploy di staging con l'opzione che crea l'admin di prova (`setup_admin`).
3. Poi apri `https://ephorax-admin-staging.k9pro.workers.dev`, entri con quell'email e password: compare il **QR code**. Inquadralo con la tua app di autenticazione (Google Authenticator, Microsoft Authenticator, 1Password…) e inserisci il codice.
4. Il testo sotto il QR (lettere maiuscole e numeri) è il segreto: salvalo come secret `STAGING_ADMIN_TOTP`. Serve al test automatico per generare i codici; non è il codice a 6 cifre.

### 4. Quando hai finito
Scrivimi solo i nomi dei secret che hai creato. Io lancio il deploy di staging, controllo TC-273 e chiudo T-07.

## Prove sui dispositivi

**T-34 (lista manuale di `docs/13`, "Prima del rilascio").** Le prove automatiche (axe, 44×44, testo al 200%, tema scuro, tablet) sono verdi. Restano da fare a mano, con i telefoni veri e su staging, i punti di quella lista: iPhone SE / notch / Dynamic Island / Android con foro; testo di sistema al massimo su Timbra, Servizio, Nuova spesa; VoiceOver e TalkBack su Timbra; pannello su Chrome, Edge, Safari a 1280 e 1920 px; inviti e reset su Gmail e Outlook; notifiche toccate con l'app chiusa; `curl -I` delle intestazioni. Quando le fai, segnami cosa non va.

Ognuna con: cosa preparo io, cosa fai tu, cosa deve succedere. Le faccio partire io quando il ticket è pronto e ti scrivo quando tocca a te.

| Caso | Ticket | Dispositivo | Cosa fai | Cosa deve succedere |
|---|---|---|---|---|
| TC-277 | T-08 | iPhone vero (iOS 16.4+) | apri la PWA di prova da Safari, Aggiungi alla schermata Home, apri dall'icona, dai il permesso notifiche; ti mando una push di prova; la tocchi con l'app chiusa | arriva la notifica; il tocco apre `/turni/{id}` nella PWA |
| TC-278 | T-08 | Android vero | installi l'APK di prova dal link che ti mando; dai il permesso notifiche; ti mando una push | arriva con l'app chiusa (Expo + FCM) |
| TC-280 | T-08 | casella Gmail e Outlook tue | ti mando un invito e un reset password | arrivano in Posta in arrivo, non nello spam; i link aprono l'ambiente giusto |
| TC-374 | T-24 | Android e iPhone | con l'app chiusa ricevi una notifica per ogni tipo di 11 (te le mando io in staging) | ognuna arriva e il tocco apre la schermata del suo link |
| TC-419 | T-36 | i tuoi telefoni, produzione | dopo il tuo sì al rilascio: APK dal link, PWA dalla Home, entri come admin, invito a una Gmail, controlli il primo backup su R2 | tutto funziona in produzione; nessun dato reale prima del tuo sì |
| TC-452 | T-33 | due Android (APK) e un iPhone (PWA), staging con `CF_REALTIME_*` | dal primo Android mandi un SOS col pulsante e lasci l'app aperta (dai i permessi di microfono e telecamera); sul secondo Android e sull'iPhone apri l'SOS da M-22b e tocchi **Guarda e ascolta** | sul primo compare "Chi ti aiuta ti vede e ti sente."; sugli altri due entro qualche secondo si vede la telecamera posteriore e si sente l'audio; **Chiudi la diretta** la ferma; sull'iPhone non parte nessuna diretta quando è lui a mandare l'SOS |
| TC-453 | T-33 | gli stessi telefoni, dashboard Cloudflare Realtime | con la diretta guardata: metti in secondo piano l'app di chi ha mandato l'SOS, poi la riapri; poi chiudi l'SOS; dopo 10 minuti guardi l'uso nella dashboard | in secondo piano la diretta si ferma (chi guarda vede "Diretta non disponibile" o la card sparisce) e riparte alla riapertura; a SOS chiuso la card sparisce per tutti; nessun file audio o video sui telefoni né su Supabase; traffico nell'ordine di 0,2 GB per ora per chi guarda |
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

## Admin della CI su staging (09/12/2026)
TC-273 (controllo di staging nel deploy) entra con un admin solo suo, "Admin CI" (`ci-admin@ephorax.test`), con password e verifica in due passaggi generate a caso: secret `STAGING_ADMIN_EMAIL/PASSWORD/TOTP`, copia in `~/.ephorax-secrets/staging-ci-admin-*.txt`. Il tuo admin di staging è solo tuo: cambiarne la password non rompe più la CI.

## Prova dello squillo SOS ad app chiusa (S-2b, D-79), 10 minuti
Serve l'APK nuovo (chiedimi la build) su due Android, con due utenti di staging in servizio (timbratura aperta) sullo stesso turno.
1. Sul telefono B chiudi Ephorax (scorri via dalle app recenti) e blocca lo schermo.
2. Dal telefono A manda un SOS (tieni premuto 2 s).
3. Su B: entro pochi secondi si accende lo schermo con l'SOS a tutto schermo e squilla di continuo, anche con Non disturbare (se hai dato l'accesso in M-22c).
4. Non rispondere: dopo 60 s smette e resta la notifica "SOS" con Accetta e Rifiuta.
5. Rifai con un altro SOS e tocca **Rifiuta**: smette, l'app non si apre; su A nella schermata dell'SOS B risulta che ha rifiutato.
6. Rifai e tocca **Accetta**: smette, si apre la schermata dell'SOS; su A compare "{nome} si sta occupando del tuo SOS."
7. Rifai e, mentre B squilla, chiudi l'SOS da A: su B lo squillo smette.
Dimmi a quale punto qualcosa non va.

## Passo per passo: prove di T-08

Il codice delle prove è pronto. TC-275 (Web Push), TC-276 (PDF) e TC-279 (intestazioni del pannello su Workers) sono già verdi. Mancano le prove che chiedono te o un tuo account. Nessuna blocca i ticket successivi: intanto vado avanti con T-10.

### A. Push sull'iPhone (TC-277), 5 minuti
1. Su iPhone, in **Safari**, apri `https://ephorax-app-staging.k9pro.workers.dev/prova-push`.
2. Condividi → **Aggiungi alla schermata Home**. Chiudi Safari e apri **l'icona** sulla Home.
3. Premi **Attiva le notifiche e mandami una push**, poi **Consenti**.
4. Subito dopo chiudi l'app (scorri via dal multitasking). Entro 20 secondi arriva la notifica "Prova push di T-08".
5. Toccala: si apre la PWA su `/turni/prova-t08`. La schermata del turno non c'è ancora (arriva con T-11): basta che si apra la PWA a quell'indirizzo.
Scrivimi cosa è successo (o una foto del testo grigio sotto il pulsante, se qualcosa non va).

### B. Cloudflare R2 per i backup (TC-281)
R2 è gratis fino a 10 GB ma Cloudflare chiede una carta registrata: per questo lo fai tu.
1. dash.cloudflare.com → **R2 Object Storage** → attiva il piano Free (registri la carta; non si paga sotto i 10 GB).
2. **Create bucket**: `ephorax-backup-staging` (posizione: Europa). Più avanti, per la produzione, `ephorax-backup`.
3. Token: **Manage Account → Account API Tokens** → il token di Ephorax → **Edit** → aggiungi il permesso **Account · Workers R2 Storage · Edit** → salva (il valore del token non cambia).
4. GitHub → Settings → Secrets and variables → Actions → scheda **Variables** → **New repository variable**: `R2_STAGING_BACKUP_BUCKET` = `ephorax-backup-staging`.
Scrivimi "R2 fatto": lancio il backup di staging con il ripristino di prova.

### C. Email da Aruba (TC-280)
1. Supabase → progetto **ephorax-staging** → **Authentication → Emails → SMTP Settings** → **Enable custom SMTP**.
2. Sender email `noreply@k9pro.it`, sender name `Ephorax`, host `smtps.aruba.it`, porta `465`, username `noreply@k9pro.it`, password della casella (la scrivi tu lì, non in chat). Salva.
3. Dimmi a quali tue caselle Gmail e Outlook mando l'invito e il reset (gli indirizzi puoi scriverli in chat: non sono segreti).

### D. Push su Android (TC-278)
**Fatto l'08/12/2026** (Claude in Chrome, con il sì di Andrea): progetto Firebase `ephorax-48f14` (Spark), app Android `it.k9pro.ephorax`, `GOOGLE_SERVICES_JSON` (file, segreto, preview + production) e chiave FCM V1 su expo.dev (account `k9pro`, progetto `ephorax`, `extra.eas.projectId` in app.json); robot Expo `ephorax-ci` (Developer) con token in `%USERPROFILE%\.ephorax-secrets\expo-token.txt` (da mettere come secret `EXPO_TOKEN` quando si riattiva la CI); variabili EAS `preview` con l'indirizzo e la chiave anonima di staging; keystore generato da EAS alla prima build. I passi sotto restano come riferimento.

1. Crea un account su expo.dev, poi **Account settings → Access tokens → Create token**: salvalo come secret `EXPO_TOKEN`.
2. console.firebase.google.com → **Aggiungi progetto** `ephorax` (Analytics non serve) → aggiungi un'app **Android** con package `it.k9pro.ephorax` → scarica `google-services.json` → caricalo su expo.dev → progetto Ephorax → **Environment variables** → `GOOGLE_SERVICES_JSON`, tipo **File**, ambienti *preview* e *production* (l'APK si costruisce sui server di EAS, che non vedono i secret di GitHub; dal T-36 lo legge `apps/mobile/scripts/google-services.mjs`).
3. Firebase → Impostazioni progetto → **Account di servizio** → **Genera nuova chiave privata** (file JSON) → caricalo su expo.dev → progetto Ephorax → **Credentials → Android → FCM V1 service account key**.
Poi preparo io l'APK di prova con EAS e ti mando il link.

## Backup (TC-281, TC-405)

Il workflow `backup.yml` c'è da T-08: ogni notte (02:30 UTC) fa il backup della produzione, quando la produzione esiste; a mano fa staging e, solo per staging, un ripristino di prova da R2 su un progetto vuoto. Non tocca la produzione finché non lo lanci tu.

### Prova di ripristino mensile sul tuo PC (D-70), 15 minuti una volta sola

Ogni mese, il 2 alle 10:00, il PC scarica il backup del primo del mese da R2, lo decifra e lo ripristina in un Supabase locale vuoto (Docker), poi controlla che righe e file tornino tutti. Il report è in `%LOCALAPPDATA%\Ephorax\restore\report\AAAA-MM.txt`; l'esito si vede anche in Utilità di pianificazione › Ephorax › Prova di ripristino (0 = riuscito). Serve che quel giorno il PC sia acceso, con te collegato e Docker Desktop aperto; se salta, lanci `scripts\restore-local\ripristino-mensile.ps1` a mano.

Una volta sola:
1. Installa `age`: in PowerShell `winget install FiloSottile.age` (poi chiudi e riapri PowerShell).
2. Su Cloudflare › R2 › Gestisci token API crea un token **di sola lettura** solo sul bucket dei backup di produzione. Tienilo a portata: lo scrivi tu al punto 4, non va mandato a nessuno.
3. Metti la chiave privata `age` della produzione in un file temporaneo (es. sul desktop `age.key`, copiata dal gestore di password).
4. Dalla cartella del repository: `powershell -ExecutionPolicy Bypass -File scripts\restore-local\installa.ps1 -AgeKeyFile $HOME\Desktop\age.key -Bucket <bucket R2 dei backup> -AccountId <ID account Cloudflare> -Ora`. Ti chiede il token (non si vede mentre scrivi). Chiave e token vengono salvati cifrati con il tuo utente Windows (DPAPI): li può leggere solo il tuo utente su questo PC; non finiscono su GitHub, Cloudflare o Supabase. Con `-Ora` fa subito la prima prova.
5. Cancella il file `age.key` del punto 3.

Prima del rilascio la produzione non ha ancora backup: la prova scrive "NON riuscito" perché non trova `db/monthly/…`. Per provarla prima puoi usare il bucket di staging e un backup giornaliero: `ripristino-mensile.ps1 -Cartella daily -Giorno 2026-12-04`.

## Passo per passo: notifiche push vere (T-24, TC-374)
Serve una volta per staging e una per la produzione. Nessun valore va in chat: solo nei secret e nell'editor SQL di Supabase.
1. Genera un segreto lungo (per esempio con un generatore di password, 40 caratteri) e salvalo come secret GitHub `STAGING_PUSH_WEBHOOK_SECRET` (e uno diverso `PROD_PUSH_WEBHOOK_SECRET`). Per la produzione servono anche `PROD_VAPID_PUBLIC_KEY` e `PROD_VAPID_PRIVATE_KEY` (te le genero io in un file fuori dal repository quando arriviamo al rilascio) e, se usi un token Expo, `EXPO_ACCESS_TOKEN`.
2. Nel progetto Supabase (staging, poi produzione) → SQL Editor, esegui sostituendo i due valori:
   `select vault.create_secret('<lo stesso segreto del punto 1>', 'push_webhook_secret');`
   `select vault.create_secret('https://<ref del progetto>.supabase.co', 'edge_base_url');`
3. Dimmi "fatto": al deploy successivo `deploy.yml` passa il segreto alla funzione `push` e le notifiche partono.
4. TC-374: sul telefono Android (APK) e sull'iPhone (PWA sulla schermata Home) controlli che arrivino turno assegnato, fuori zona e SOS, e che il tocco apra la schermata giusta anche con l'app chiusa.
