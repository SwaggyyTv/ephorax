# 02 · Stack e architettura

Lo stack è fissato (decisione D-01, confermata il 26/11/2026). Non aggiungere librerie fuori da questa lista senza scriverlo in `16-decisioni-aperte.md`.

## Stack

| Livello | Scelta | Versione minima |
|---|---|---|
| Linguaggio | TypeScript, `strict: true` | 5.5 |
| Monorepo | pnpm workspaces + Turborepo | pnpm 9, turbo 2 |
| App mobile | Expo (React Native) con Expo Router. Target: Android nativo (APK) e **web PWA per iPhone** (`npx expo export --platform web`, react-native-web) | SDK 52 |
| Pannello admin | Next.js App Router **esportato come sito statico** (`output: 'export'`): solo client components che leggono da Supabase, niente codice server. Pubblicato come asset statici di Cloudflare Workers (D-22, D-26) | 15 |
| Backend | Supabase: Postgres 15, Auth, Storage, Realtime, Edge Functions, pg_cron | progetto in regione **eu-central-1** |
| Validazione | zod, schemi condivisi in `packages/shared` | 3 |
| Stato server | TanStack Query | 5 |
| Stato locale mobile | Zustand | 4 |
| Coda offline | expo-sqlite su Android; IndexedDB (idb-keyval) sulla PWA, dietro la stessa interfaccia `src/offline/store.ts` | — |
| Posizione | expo-location, solo foreground | — |
| SOS nativo (D-69) | `@notifee/react-native` 9: servizio in primo piano durante il turno (tipo `specialUse`, plugin locale `apps/mobile/plugins/with-sos-service.js`, che forza anche WorkManager 2.10 e aggiunge le regole R8 per il suo database Room: senza, l'APK release si chiude all'avvio) | 9.1 |
| Foto scontrino | expo-image-picker + expo-image-manipulator (JPEG, lato lungo 1600 px, qualità 0.7) | — |
| Notifiche push | Android: expo-notifications + Expo Push Service, che consegna tramite Firebase Cloud Messaging (serve un progetto Firebase, vedi "Rilascio"). PWA: Web Push (service worker + chiavi VAPID, libreria `web-push` nella Edge Function; se non gira nel runtime Deno, una libreria basata su Web Crypto, da verificare in T-08) | — |
| i18n | i18next + react-i18next, file in `packages/shared/i18n/it.json` (l'inglese `en.json` arriva dopo il primo rilascio, D-13) | — |
| Date | date-fns + date-fns-tz, fuso **Europe/Rome** | 3 |
| Export | exceljs (Excel) e pdf-lib (PDF), dentro le Edge Functions. pdf-lib non usa il file system e incorpora le foto JPEG così come sono salvate, senza ricodificarle (limite di CPU, vedi "Limiti dei piani gratuiti"). Lo ZIP dei PDF lo crea il browser del pannello con `client-zip` | — |
| Mappe | Telefono: nessuna libreria di mappe; schema del raggio in SVG e link **Apri in Mappe** (Apple Mappe o Google Maps). Pannello: Leaflet con le tile di OpenStreetMap (D-25) | Leaflet 1.9 |
| Email di sistema | SMTP personalizzato in Supabase Auth con la casella `noreply@k9pro.it` di Aruba (D-27). L'SMTP predefinito di Supabase invia solo ai membri del team Supabase: inviti e reset non arriverebbero agli operatori | — |
| Test | Vitest (unit), Playwright (admin e2e), Maestro (mobile e2e), pgTAP (SQL) | — |
| Lint e format | ESLint + Prettier, config condivisa | — |
| Hosting web | Cloudflare Workers, piano Free: pannello e PWA iPhone come **asset statici** (nessuno script che gira a ogni richiesta), deploy con `wrangler` | wrangler 3 |
| Build Android | EAS Build, profilo `apk` | — |
| CI | GitHub Actions: lint, typecheck, test, migrazioni su DB effimero, build statiche di pannello e PWA; deploy (vedi "Rilascio"); backup notturno di database e file | — |

### Target iPhone: PWA (D-02, D-71)

**Andrea, 04/12/2026 (D-71): per ora niente app iOS nativa.** Su iPhone si usa la PWA, con l'SOS ridotto descritto nella tabella qui sotto.

Primo rilascio gratuito su iPhone: la stessa app Expo esportata per il web e installata da Safari con "Aggiungi alla schermata Home" (iOS 16.4 o successivo). Servono `manifest.webmanifest`, icone, un service worker (cache dell'app per l'offline, ricezione delle push) e HTTPS. L'export web è a pagina singola (`web.output: 'single'` in `app.json`) e il Worker degli asset ha `not_found_handling = 'single-page-application'`: così un link diretto di una notifica (`/turni/{id}`, `/sos/{id}`) apre l'app invece di un errore 404. La PWA si pubblica su Cloudflare come il pannello (D-22), su un indirizzo `*.workers.dev` (il DNS di k9pro.it resta su Aruba).

**L'indirizzo della PWA non cambia mai: `*.workers.dev` per sempre (D-24, decisa da Andrea il 27/11/2026).** Su iPhone l'indirizzo è l'identità della PWA: dati offline, accesso, permesso per le notifiche e posizione valgono solo per quell'indirizzo. Se cambia, ogni operatore deve cancellare l'icona, aprire il nuovo indirizzo in Safari, aggiungerlo di nuovo alla schermata Home, rifare l'accesso e ridare i permessi; quello che era in coda offline sul vecchio indirizzo resta lì. Per questo il sottodominio dell'account Cloudflare (`<account>.workers.dev`) si sceglie prima del primo deploy (T-07) e non si cambia più, e il Worker di produzione `ephorax-app` non si rinomina.

Cosa cambia rispetto all'app nativa, e va gestito nel codice con `Platform.OS === 'web'`:

| Funzione | Android nativo | PWA su iPhone |
|---|---|---|
| Notifiche push | sì | sì, **solo se la PWA è sulla schermata Home** e l'utente dà il permesso; niente suono di allarme che ignora il silenzioso (SOS) |
| Posizione all'entrata | sì | sì, con l'app aperta (Safari chiede il permesso) |
| Foto scontrino | fotocamera | `<input type="file" accept="image/*" capture>`, compressione con canvas |
| Coda offline | SQLite | IndexedDB; dati tenuti finché la PWA è installata, Safari può cancellarli se lo spazio è poco (l'app chiede lo storage persistente, vedi `12`) |
| Vibrazione dell'SOS | sì | no (Safari non supporta la vibrazione): l'anello che si riempie resta |
| SOS (D-69, D-71) | completo: pulsante e 4 pressioni dei tasti del volume anche a schermo spento (durante il turno), servizio in primo piano, squillo ripetuto con Accetta/Rifiuta anche ad app chiusa, Non disturbare ignorato, microfono, telecamera e posizione dal vivo da chi lo manda | **ridotto**: solo il pulsante con l'app aperta, posizione del momento, Accetta/Rifiuta dall'app, notifica time-sensitive (niente squillo ripetuto, Non disturbare può silenziarla); chi riceve su iPhone **guarda e ascolta** la diretta nel browser (WebRTC), ma dall'iPhone non parte una diretta |
| Sessione | `expo-secure-store` | storage del browser (vedi `15`) |
| Face ID all'apertura | facoltativo | no |
| Aggiornamenti | nuovo APK | automatici al prossimo avvio |

Le altre librerie Expo usate (Router, location, image-manipulator) hanno la versione web; quelle senza (secure-store, local-authentication, haptics) si chiamano solo su Android. Niente mappe native (react-native-maps non funziona sul web): sul telefono si usa lo schema SVG e il link **Apri in Mappe** (D-25).

I link interni (`ephorax://…`) esistono solo nell'APK. Sulla PWA ogni link di notifica o email è un indirizzo web normale, `{NEXT_PUBLIC_APP_URL}/{percorso}` (vedi `11`).

### Perché così

- **Expo**: un solo codice per Android e PWA iPhone (e domani per l'app nativa iPhone, senza riscrivere), gestisce notch, Dynamic Island e barre di sistema con `react-native-safe-area-context`. Distribuzione: APK su Android, PWA su iPhone.
- **Next.js per l'admin**: gli admin lavorano dal browser, su Mac e Windows, senza installare niente.
- **Supabase**: Postgres con permessi per riga (RLS), login, archivio foto privato, tempo reale per chat e schermata Servizio. Regione UE per il GDPR.
- **Regole di business in Postgres** (funzioni RPC): la stessa regola vale per app e pannello, e un client modificato non può aggirarla.

## Struttura del repository

```
Ephorax/
├─ apps/
│  ├─ mobile/                 # Expo
│  │  ├─ app/                 # Expo Router: una cartella per scheda
│  │  │  ├─ (auth)/login.tsx
│  │  │  ├─ (tabs)/_layout.tsx
│  │  │  ├─ (tabs)/turni/index.tsx
│  │  │  ├─ (tabs)/turni/[shiftId].tsx
│  │  │  ├─ (tabs)/timbra.tsx
│  │  │  ├─ (tabs)/servizio.tsx
│  │  │  ├─ (tabs)/spese.tsx
│  │  │  ├─ (tabs)/chat/index.tsx
│  │  │  ├─ (tabs)/chat/[channelId].tsx
│  │  │  ├─ (tabs)/altro/...           # include altro/certificazioni (deep link)
│  │  │  ├─ sos/[sosId].tsx            # deep link della notifica SOS
│  │  │  ├─ (tabs)/pianifica.tsx       # admin
│  │  │  ├─ (tabs)/approva.tsx         # admin
│  │  │  └─ (tabs)/ore.tsx             # admin
│  │  ├─ src/components/      # componenti UI (vedi 10-design-system)
│  │  ├─ src/features/        # una cartella per funzione: punch, service, expenses...
│  │  ├─ src/offline/         # coda SQLite e sincronizzazione
│  │  └─ src/lib/             # client supabase, query keys, location
│  └─ admin/                  # Next.js, export statico (+ wrangler.jsonc, public/_headers)
│     ├─ app/(auth)/login/page.tsx
│     ├─ app/(panel)/calendario/page.tsx
│     ├─ app/(panel)/operatori/page.tsx
│     ├─ app/(panel)/operatori/scheda/page.tsx   # ?id=… (l'export statico non ha rotte dinamiche)
│     ├─ app/(panel)/cani/page.tsx
│     ├─ app/(panel)/ferie/page.tsx
│     ├─ app/(panel)/ore/page.tsx
│     ├─ app/(panel)/spese/page.tsx
│     ├─ app/(panel)/report/page.tsx
│     ├─ app/(panel)/registro/page.tsx
│     └─ app/(panel)/impostazioni/...
├─ packages/
│  ├─ shared/                 # tipi DB generati, zod, regole pure, i18n
│  │  ├─ src/db.types.ts      # generato: supabase gen types
│  │  ├─ src/schemas/         # zod per ogni input RPC
│  │  ├─ src/rules/           # funzioni pure: workMinutes, inZone, conflicts (copia client)
│  │  └─ i18n/it.json          # en.json dopo il primo rilascio (D-13)
│  ├─ tokens/                 # design token (colori, spazi, raggi, tipografia)
│  └─ config/                 # eslint, tsconfig, prettier
├─ supabase/
│  ├─ migrations/             # SQL numerati: 0001_schema.sql, 0002_rls.sql, 0003_rpc.sql...
│  ├─ functions/              # Edge Functions (elenco in 07); i job pianificati sono SQL (job_*)
│  ├─ scripts/                # backup-storage.ts (CI, backup dei file su R2)
│  ├─ seed.sql                # dati di esempio del mockup
│  └─ tests/                  # pgTAP
├─ docs/                      # questi documenti
└─ Ephorax Mockup.html
```

## Flusso dei dati

```
App mobile / Pannello admin
   │  letture: SELECT diretti sulle tabelle, filtrati da RLS
   │  scritture di business: supabase.rpc('nome_funzione', {...})
   │  scritture semplici (anagrafiche admin): INSERT/UPDATE con RLS
   ▼
Postgres (Supabase)
   │  funzioni RPC: controllano permessi, regole, scrivono audit_log e notifications
   │  trigger: insert su notifications → webhook (header segreto) → Edge Function push
   │  trigger di audit sulle anagrafiche modificate direttamente dal pannello
   ▼
pg_cron → funzioni SQL job_* (promemoria, scadenze, conservazione)
Edge Functions: push, invite-user, set-user-active, reset-mfa, export-hours, export-expenses,
                archive-expense-report, purge-receipts
Storage bucket "receipts" (privato, niente sovrascrittura, URL firmati 10 minuti creati dal client)
Storage bucket "archives" (privato, PDF di R-78, solo admin)
Realtime: chat_messages, time_entries, breaks, shifts, shift_assignments, notifications, sos_events (vedi 07)
```

Regola fissa: **ogni azione elencata in `07-api.md` passa da una RPC**. Il client non fa mai `update` diretti su `time_entries`, `breaks`, `expense_reports`, `shift_swaps`, `leave_requests`, `shifts.service_status`.

## Ambienti

| Ambiente | Supabase | Android | iPhone (PWA) | Pannello admin |
|---|---|---|---|---|
| `local` | `supabase start` (Docker) | dev build (`expo run:android`) | `npx expo start --web` | `pnpm --filter admin dev`; prova del sito statico con le sue intestazioni con `pnpm --filter admin preview` |
| `staging` | progetto `ephorax-staging` | APK EAS profilo `staging`, link interno | Worker `ephorax-app-staging` → `ephorax-app-staging.<account>.workers.dev` | Worker `ephorax-admin-staging` → `ephorax-admin-staging.<account>.workers.dev` |
| `production` | progetto `ephorax-prod` | APK EAS profilo `production`, link di download (D-03) | Worker `ephorax-app` → `ephorax-app.<account>.workers.dev` | Worker `ephorax-admin` → `ephorax-admin.<account>.workers.dev` |

Gli indirizzi `*.workers.dev` evitano di spostare il DNS di k9pro.it, che resta su Aruba con sito e mail (D-22, D-24). `<account>` è il sottodominio dell'account Cloudflare, lo stesso per staging e produzione: si sceglie una volta, prima del primo deploy in T-07 (meglio il nome dell'azienda, es. `k9pro` se libero, quindi `ephorax-app.k9pro.workers.dev`), e non si cambia, perché cambiarlo cambia l'indirizzo della PWA (D-24, vedi sopra). Lo stesso vale per i nomi dei Worker di produzione `ephorax-app` ed `ephorax-admin`, che fanno parte dell'indirizzo: non si rinominano, e nella loro configurazione `wrangler.jsonc` `"workers_dev": true` è scritto in modo esplicito.

Un dominio personalizzato (es. `app.k9pro.it`) **non** si aggiunge con un semplice CNAME su Aruba: Cloudflare collega un dominio a un Worker solo se il DNS di quel dominio è gestito da Cloudflare. Per questo si resta su `*.workers.dev` (D-24). Se un giorno servisse un dominio, le strade sarebbero due: spostare il DNS di k9pro.it su Cloudflare (gratis, ma vanno ricreati prima tutti i record di posta e sito di Aruba) oppure un dominio separato con DNS su Cloudflare. In entrambi i casi ogni iPhone dovrebbe reinstallare la PWA. Il codice non cambia: tutti gli indirizzi vengono da variabili d'ambiente.

In Supabase (Auth → URL Configuration) vanno registrati come *Site URL* e *Redirect URLs* gli indirizzi del pannello e della PWA di quell'ambiente: servono a invito, reset password e MFA.

Email di Auth (inviti, reset password): in Auth → SMTP Settings si imposta l'SMTP personalizzato (D-27), per produzione e staging: server `smtps.aruba.it`, porta 465, utente e password della casella `noreply@k9pro.it`, mittente "Ephorax". Senza, Supabase invia solo agli indirizzi dei membri del team Supabase e con un limite di poche email all'ora. Il limite di invio si regola in Auth → Rate Limits. I testi delle email (invito, reset) si scrivono in italiano nei template di Auth.

Variabili d'ambiente (file `.env.example` da creare):

```
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=        # solo Edge Functions e CI, mai nei client
EXPO_ACCESS_TOKEN=                # solo Edge Function push
EXPO_PUBLIC_VAPID_PUBLIC_KEY=     # Web Push della PWA (pubblica)
VAPID_PRIVATE_KEY=                # solo Edge Function push
PUSH_WEBHOOK_SECRET=              # header del webhook notifications → push
NEXT_PUBLIC_APP_URL=              # indirizzo della PWA (link nelle email e nel pannello)
NEXT_PUBLIC_ADMIN_URL=            # indirizzo del pannello (link negli export, D-04)
CLOUDFLARE_API_TOKEN=             # solo CI: deploy dei Worker
CLOUDFLARE_ACCOUNT_ID=            # solo CI
R2_BACKUP_BUCKET=                 # solo CI: bucket dei backup cifrati
AGE_RECIPIENT=                    # solo CI: chiave pubblica age (la privata la tiene l'admin)
SUPABASE_DB_URL=                  # solo CI: Session pooler (IPv4, porta 5432) per db dump
EXPO_TOKEN=                       # solo CI: EAS Build
CF_REALTIME_APP_ID=               # solo Edge Function sos-live: app del Cloudflare Realtime SFU (D-69 S-9, D-75)
CF_REALTIME_TOKEN=                # solo Edge Function sos-live: token dell'app SFU, mai nei client
```

Le variabili `NEXT_PUBLIC_*` ed `EXPO_PUBLIC_*` finiscono nel codice pubblicato: mai segreti lì. Pannello e PWA sono statici: le loro variabili entrano nel build (una build per ambiente) e non hanno segreti. I segreti stanno solo nei secret di GitHub Actions e delle Edge Functions (`supabase secrets set`). La chiave FCM per le push Android non è una variabile: si carica una volta su EAS (vedi "Rilascio").

`SUPABASE_DB_URL` usa il **Session pooler** di Supabase (Dashboard → Connect), non la connessione diretta: sul piano Free la connessione diretta è solo IPv6 e i runner di GitHub Actions non hanno IPv6.

Nel database di test e in CI: `alter database ... set app.test_mode = 'on'` (abilita `app_now()` con `app.now`, vedi 07). Mai in staging e produzione.

## Comandi

```
pnpm install
pnpm dev                 # avvia admin e mobile in parallelo
pnpm db:start            # supabase start
pnpm db:reset            # applica migrazioni + seed
pnpm db:types            # rigenera packages/shared/src/db.types.ts
pnpm test                # vitest + pgTAP
pnpm e2e:admin           # playwright
pnpm lint && pnpm typecheck
pnpm --filter admin preview       # next build (export statico in out/) + wrangler dev
pnpm --filter admin deploy:staging  # next build && wrangler deploy --env staging
pnpm --filter mobile web:build    # expo export --platform web → dist/ (PWA)
pnpm --filter mobile web:deploy:staging
eas build -p android --profile staging
```

## Rilascio

| Cosa | Quando | Come |
|---|---|---|
| Migrazioni Supabase | merge su `main` → staging; tag `v*` → produzione | `supabase db push` da GitHub Actions |
| Edge Functions | come le migrazioni | `supabase functions deploy` |
| Pannello admin | merge su `main` → staging; tag `v*` → produzione | GitHub Actions: `next build` (export statico in `out/`), `wrangler deploy --env <ambiente>` del Worker di soli asset. Le intestazioni di sicurezza (CSP e le altre di `15`) stanno nel file `public/_headers`, perché un sito statico non ha middleware |
| PWA iPhone | come il pannello | `expo export --platform web`, poi `wrangler deploy` del Worker di asset statici, con il suo `_headers`. Il service worker ha una versione: alla nuova versione la PWA si aggiorna al riavvio successivo |
| APK Android | a mano, quando serve una nuova versione nativa | `eas build -p android --profile production`; il link di download dell'APK si pubblica nella PWA (pagina "Scarica per Android") e in Annunci. L'app controlla `settings.min_android_version` e chiede di aggiornare. Una volta sola, prima del primo build: progetto Firebase dell'azienda, `google-services.json` nel progetto Expo (`android.googleServicesFile`) e chiave di servizio FCM v1 caricata su EAS (`eas credentials`). Senza, le push Android non arrivano |
| Pull request | ogni PR | lint, typecheck, test, pgTAP su DB effimero, build statiche di pannello e PWA |
| Backup del database | ogni notte | GitHub Actions: `supabase db dump` con `SUPABASE_DB_URL`, in **tre file** (ruoli `--role-only`, schema, dati `--data-only --use-copy`: senza `--data-only` il dump contiene solo lo schema), compressi, cifrati con `age`, su Cloudflare R2. I dump giornalieri restano 30 giorni, quello del primo del mese 13 mesi (regole di ciclo di vita del bucket). Supabase Free non ha backup automatici |
| Backup dei file | ogni notte, nello stesso job | `supabase/scripts/backup-storage.ts`: elenca con la service role i file nuovi di `receipts` e `archives` dall'ultimo backup riuscito, li cifra con `age` e li carica su R2 (`wrangler r2 object put`). Poi segna `expense_reports.archive_backed_up_at` sulle note il cui PDF è su R2. Su R2 gli scontrini restano 400 giorni, i PDF di `archives` per sempre. Il backup del database **non** contiene i file, solo i loro metadati |

Ordine di un rilascio: migrazioni → Edge Functions → pannello e PWA. L'APK si rilascia solo quando cambia il codice nativo; per le modifiche di sola logica JS si può valutare più avanti EAS Update.

Quando il job di backup finisce bene scrive `job_runs(job = 'backup', run_key = data)` con la service role. Se fallisce o non parte, `job_backup_check` avvisa gli admin nell'app (`backup_missing`, `11`); in più GitHub manda un'email a chi ha modificato per ultimo la pianificazione del workflow, che deve essere un admin (vedi `15`, "Backup e ripristino").

### Limiti dei piani gratuiti

| Servizio | Limite che conta | Cosa facciamo |
|---|---|---|
| Cloudflare Workers Free | 100.000 richieste al giorno e 10 ms di CPU per richiesta, ma **solo per gli script**; le richieste agli asset statici sono gratuite e senza limite | Pannello e PWA sono solo asset statici (D-26): nessun limite raggiungibile. Niente ottimizzazione immagini di Next (`images.unoptimized = true`) |
| Supabase Free, database | 500 MB | Con 20 persone pochi MB all'anno; le ore si cancellano dopo 18 mesi (R-95) |
| Supabase Free, storage | 1 GB in tutto, 50 MB per file | Banner di R-79, archivio PDF e liberazione dello spazio (R-78) |
| Supabase Free, Edge Functions | 2 s di CPU per richiesta (l'attesa di rete non conta), 256 MB di memoria, 150 s di durata | Un PDF per chiamata, foto incorporate senza ricodifica, niente ZIP sul server (R-78). Misurato in T-08 (TC-276, Deno 2.5, 29/11/2026): PDF di 31 pagine con 30 JPEG da 1600×1200 in 114–192 ms di CPU, +30 MB di memoria; il file pesa quanto la somma dei JPEG (29 MB con JPEG di prova da ~1 MB, con scontrini veri da 200–400 kB circa 6–12 MB). Web Push con sola Web Crypto (RFC 8291/8292, niente libreria `web-push`): una push cifrata e firmata in meno di 30 ms |
| Supabase Free, Auth | SMTP predefinito solo per i membri del team; scadenza per inattività delle sessioni solo sui piani a pagamento | SMTP personalizzato (D-27); uscita per inattività fatta dall'app (`15`) |
| Supabase Free, progetto | si mette in pausa dopo circa una settimana senza attività | Produzione: le timbrature quotidiane la tengono attiva; dopo una chiusura lunga (es. agosto) controllare che sia attiva prima della riapertura. Staging si mette in pausa: si riattiva dalla dashboard |
| Cloudflare R2 | 10 GB gratis, richiede una carta registrata sull'account | Bastano per anni (stima in `15`) |

Se un limite non basta: Workers Paid costa 5 $ al mese (D-22), Supabase Pro 25 $ al mese. Si passa solo quando serve, un upgrade alla volta.

## Convenzioni

- Nomi tabelle e colonne in inglese, `snake_case`. Testi utente solo da i18n, mai stringhe nel codice.
- Orari salvati come `timestamptz` in UTC. Mostrati in Europe/Rome. Formato orario `HH:mm`, date `ven 27 nov`.
- Importi in **centesimi interi** (`amount_cents`). Mai float per il denaro.
- Ogni RPC restituisce `jsonb` con la forma `{ ok: true, data }` oppure solleva un errore con `code` da `07-api.md`. Unica eccezione: i rifiuti definitivi delle azioni arrivate dalla coda offline, che rispondono `{ ok: false, error }` (`07`, regola 8b).
- Ogni vista esposta ai client si crea `with (security_invoker = true)` (altrimenti salta la RLS). Ogni funzione: `revoke ... from public, anon`.
- Un componente per file. Nessun file sopra 300 righe: dividi.
- Commit piccoli, uno per ticket di `14-piano-di-lavoro.md`, messaggio `T-xx: descrizione`.
