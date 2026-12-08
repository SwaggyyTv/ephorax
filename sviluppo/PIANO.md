# Piano di sviluppo (Parte C)

Generato da `node scripts/piano.mjs` da `docs/14`, dal catalogo dei test (`sviluppo/catalogo-test.mjs`, vedi `TEST.md`) e da `sviluppo/piano-dati.mjs` (dipendenze e rischi). Non modificare a mano: si cambiano le fonti e si rigenera.

Ticket: 33. Test: 377 (357 automatici, 20 manuali). Ogni test appartiene a un solo ticket.

## Ordine

Quello di `docs/14`: T-01 → T-02 → T-03 → T-04 → T-05 → T-06 → T-07 → T-08 → T-10 → T-11 → T-12 → T-13 → T-14 → T-15 → T-16 → T-17 → T-18 → T-19 → T-20 → T-21 → T-22 → T-23 → T-24 → T-25 → T-26 → T-30 → T-31 → T-31b → T-32 → T-33 → T-34 → T-35 → T-36.

Unico scostamento previsto, per non restare fermo ad aspettare Andrea: le prove di T-08 su dispositivi e servizi veri (TC-277, TC-278, TC-280) e quelle che chiedono accessi (TC-273, TC-279, TC-281, TC-405) si preparano e si lasciano in `PER-ANDREA.md`; intanto si va avanti con T-10…T-23, che non dipendono dal loro esito. T-24 (push) e T-31b (PDF e backup) aspettano l'esito delle prove che li riguardano. Se arriva tardi, si fanno prima T-25…T-26 e T-30…T-31, che non ne dipendono; ogni cambio d'ordine va in `DECISIONI.md`.

## CI: cosa gira e quando

- **A ogni push (job `gate`)**: lint, typecheck, `pnpm audit`, controllo del catalogo e della copertura, `sql:check`; poi i test dei ticket già fatti (`sviluppo/ticket-fatti.json`) per gli strati unit, build, db, integ, edge, e2e-admin, pwa. Lo stack Supabase parte solo se un ticket fatto ha test di database, Edge o e2e (`scripts/needs.mjs`).
- **Maestro su emulatore Android (job `maestro`)**: consuma molti minuti (emulatore + build). Gira solo su `main` e con `workflow_dispatch`, e solo se un ticket fatto ha flussi Maestro. Durante un ticket con flussi Maestro lo lancio a mano una volta prima di chiuderlo, non a ogni push.
- **Tutti i test (job `all`)**: su `main` e a mano; può restare rosso finché i ticket non sono tutti fatti.
- **Con accessi esterni** (TC-273, 279, 281, 405 e le prove su dispositivo): fuori dal gate finché il secret non c'è; i backup in `backup.yml` (T-31b) contro staging.
- **Risparmio minuti**: `concurrency` annulla i run vecchi dello stesso ramo; si lavora su un ramo per ticket e si fa push quando un gruppo di modifiche è pronto, non a ogni riga.

## T-01 Repository e strumenti

- **Leggi**: 02.
- **Produce**: Crea il monorepo come da struttura, pnpm, Turborepo, TypeScript strict, ESLint, Prettier, `packages/config`. Script `dev`, `lint`, `typecheck`, `test`.
- **Fatto quando** (docs/14): `pnpm lint && pnpm typecheck` passano su repo vuoto; CI GitHub Actions verde (con la build statica del pannello vuoto, `output: 'export'`, e l'export web della PWA).
- **Test automatici** (5): ci: TC-200, TC-425 · build: TC-201, TC-202 · unit: TC-254
- **Dipende da**: nessuna (repository già pronto dalla Parte B).
- **Rischi e come verificarli presto**:
  - TS 6 + ESLint flat config + Expo: verificare subito che `pnpm lint` e `pnpm typecheck` girino con le cartelle `e2e` incluse.
  - `pnpm audit --audit-level high` può bloccare per una dipendenza di Expo: controllarlo al primo install, prima di scrivere codice.

## T-02 Supabase locale e schema

- **Leggi**: 04.
- **Produce**: `supabase init`, copia `0001_schema.sql` con i trigger di integrità, `supabase start`, `pnpm db:reset`. Aggiungi `app_now()` con la guardia `app.test_mode` (vedi 07, 13). Genera i tipi in `packages/shared`.
- **Fatto quando** (docs/14): tutte le tabelle esistono, i valori iniziali ci sono, `pnpm db:types` produce `db.types.ts`.
- **Test automatici** (13): db: TC-203, TC-204, TC-205, TC-206, TC-208, TC-209, TC-210, TC-105, TC-211, TC-212, TC-213, TC-214 · ci: TC-207
- **Dipende da**: T-01. Database solo in CI (niente Docker sul PC): ogni prova SQL passa da un push.
- **Rischi e come verificarli presto**:
  - Senza Docker locale il ciclo è lento: usare `pnpm sql:check` in locale per la sintassi e raggruppare le migrazioni in pochi push.
  - `app.test_mode`: in Supabase `postgres` non è superuser; `pnpm db:test-mode` (già in CI) dà il permesso. Verificato nel run del 28/11.

## T-03 RLS e funzioni di supporto

- **Leggi**: 03.
- **Produce**: `0002_rls.sql` con le funzioni `auth_role`, `is_admin`, ecc. e le policy della tabella. Bucket `receipts` con le sue policy.
- **Fatto quando** (docs/14): TC-20, TC-21, TC-22, TC-51…TC-59 e un test "RLS attiva su ogni tabella" passano, più un test che nessuna funzione di `public` è eseguibile da `anon`.
- **Test automatici** (38): db: TC-20, TC-21, TC-22, TC-49, TC-51, TC-52, TC-53, TC-54, TC-55, TC-56, TC-57, TC-58, TC-59, TC-118, TC-215, TC-216, TC-217, TC-218, TC-219, TC-220, TC-221, TC-222, TC-223, TC-224, TC-225, TC-226, TC-227, TC-228, TC-229, TC-230, TC-231, TC-232, TC-233, TC-234, TC-235, TC-236, TC-436 · build: TC-424
- **Dipende da**: T-02.
- **Rischi e come verificarli presto**:
  - Policy RLS sbagliate passano in silenzio: i 36 pgTAP girano come `authenticated` con `tt.login`; controllare che falliscano davvero prima della policy.
  - Bucket `receipts`: policy di storage diverse tra CLI locale e cloud; verificarle anche su staging in T-36.

## T-04 Dati di esempio

- **Leggi**: 04 (Dati di esempio), mockup `seed()`.
- **Produce**: `supabase/seed.sql` con utenti Auth, profili, cani, progetti, turni, timbrature, ferie, spese, chat.
- **Fatto quando** (docs/14): `pnpm db:reset` carica tutto e i numeri coincidono col mockup (8 turni, 11 timbrature, 6 spese).
- **Test automatici** (4): db: TC-237, TC-238, TC-239 · integ: TC-240
- **Dipende da**: T-02, T-03. `SEED_PASSWORD` (già default in CI, secret facoltativo).
- **Rischi e come verificarli presto**:
  - I numeri del mockup (8 turni, 11 timbrature, 6 spese) e gli orari di "adesso" vanno ricontati dalla `seed()` del mockup, non a memoria.

## T-05 Pacchetti condivisi

- **Leggi**: 05 (R-02, R-04, R-11, R-22), 10.
- **Produce**: `packages/shared/src/rules` (`workMinutes`, `breakMinutes`, `inZone`, `haversine`, `conflicts`, formattatori), `packages/tokens`, i18n `it.json` (solo italiano nel primo rilascio, D-13) con tutte le stringhe di 08, 09, 11 e gli errori di 07.
- **Fatto quando** (docs/14): TC-01…TC-10 passano.
- **Test automatici** (23): unit: TC-01, TC-02, TC-03, TC-04, TC-05, TC-06, TC-07, TC-08, TC-09, TC-10, TC-241, TC-242, TC-243, TC-244, TC-245, TC-246, TC-247, TC-248, TC-249, TC-250, TC-251, TC-252, TC-253
- **Dipende da**: T-01. Indipendente dal database: si può fare in locale con Vitest.
- **Rischi e come verificarli presto**:
  - `it.json` deve contenere ogni testo citato dai test e2e: dopo T-05 lanciare lo script di controllo dei testi su tutti i test e2e.
  - `conflicts()` TS deve restare identico a `fn_conflicts` SQL (T-13): scriverlo pensando già ai 10 casi del confronto.

## T-06 Scheletro app mobile

- **Leggi**: 02, 08 (Navigazione), 10.
- **Produce**: Expo con Expo Router, client Supabase, TanStack Query, tema chiaro/scuro dai token, componenti base (Button, Card, GroupedList, Chip, Sheet, Toast, TabBar iOS e Android), aree sicure, M-01 Login.
- **Fatto quando** (docs/14): login con un utente del seed, si vedono le 5 schede giuste per operatore, TL e admin (con selettore Sezione in Altro), **sia su Android sia nella PWA** (`expo export --platform web`, manifest, service worker, M-00).
- **Test automatici** (10): maestro: TC-70, TC-255, TC-256 · pwa: TC-70, TC-255, TC-256, TC-257, TC-258, TC-259, TC-261, TC-263 · build: TC-260 · unit: TC-426
- **Dipende da**: T-04, T-05. APK in CI con l'emulatore (Maestro); PWA con Playwright WebKit.
- **Rischi e come verificarli presto**:
  - Expo Router + export web + service worker: verificare subito che `expo export --platform web` produca manifest e SW (TC-202, TC-259).
  - Maestro sull'emulatore consuma molti minuti: i primi giri solo con `workflow_dispatch`.

## T-07 Scheletro pannello admin

- **Leggi**: 02 (Hosting web, Rilascio, Ambienti), 09 (Struttura comune), 10, 15 (MFA, intestazioni), 16 (D-24).
- **Produce**: Prima del primo deploy si sceglie il sottodominio dell'account Cloudflare (D-24): vale anche per la produzione e non si cambia più. Next.js con `output: 'export'`, `images.unoptimized`, `wrangler.jsonc` (Worker di soli asset) e `public/_headers` fin dall'inizio, barra laterale, login con MFA, blocco operatori, token CSS. Nessuna funzione che richieda un server (middleware, route handler, server actions, rotte dinamiche).
- **Fatto quando** (docs/14): TC-80 passa; un admin entra e vede tutte le voci, anche con `pnpm --filter admin preview` (sito statico con le intestazioni) e sull'indirizzo `ephorax-admin-staging.<account>.workers.dev`.
- **Test automatici** (11): e2e-admin: TC-80, TC-265, TC-266, TC-267, TC-271, TC-273*, TC-274 · build: TC-268, TC-269, TC-270, TC-272
- **Dipende da**: T-04, T-05. Sottodominio Cloudflare (D-24, già scelto: `k9pro`). Per TC-273: secret Cloudflare e Supabase staging (`PER-ANDREA.md`). Accessi chiesti dai test: cloudflare, supabase-staging.
- **Rischi e come verificarli presto**:
  - Next.js `output: 'export'` vieta middleware e rotte dinamiche: il controllo statico TC-271/t07-static lo verifica a ogni build.
  - CSP rigida con Leaflet e Supabase Realtime: provarla presto con `pnpm --filter admin preview`.

## T-08 Prove tecniche

- **Leggi**: 02 (Limiti dei piani gratuiti, Rilascio), 11, 15 (Backup e ripristino).
- **Produce**: Prototipi da buttare, uno per ogni punto che sulla carta non si può verificare: 1. PWA su un **iPhone reale** installata dalla schermata Home: permesso notifiche, Web Push mandata da una Edge Function con `web-push` (se non gira nel runtime Deno, con una libreria basata su Web Crypto), tocco che apre `/turni/{id}`; 2. APK con push via Expo e FCM (progetto Firebase, chiave caricata su EAS); 3. PDF di 30 scontrini da 1600 px con pdf-lib in una Edge Function: CPU sotto 1 s (metà del limite), memoria e dimensione del file; 4. pannello statico su Workers con `_headers`: intestazioni presenti e nessun errore CSP; 5. email di invito e reset dall'SMTP di Aruba verso Gmail e Outlook, non nello spam; 6. backup notturno completo (database in tre file e file su R2, cifrati) e ripristino su un progetto vuoto.
- **Fatto quando** (docs/14): le sei prove riescono e i numeri misurati (CPU, dimensioni, tempi) sono scritti in `02`, Limiti dei piani gratuiti. Se una prova fallisce, si sceglie l'alternativa indicata in `02` o in `16` prima di andare avanti.
- **Test automatici** (5): edge: TC-275, TC-276 · e2e-admin: TC-279* · ci: TC-281* · build: TC-437
- **Prove manuali** (3): TC-277*, TC-278*, TC-280*
- **Dipende da**: T-06, T-07. Accessi: Cloudflare, Expo/EAS, Firebase, SMTP Aruba, R2. Prove di Andrea: TC-277 (iPhone), TC-278 (Android), TC-280 (email). Accessi chiesti dai test: iphone, android, expo, firebase, cloudflare, smtp, r2, supabase-staging.
- **Rischi e come verificarli presto**:
  - Web Push in Deno: se `web-push` non gira, alternativa di 02 (libreria su Web Crypto). TC-275 lo prova contro un servizio finto.
  - PDF di 30 scontrini sotto 1 s di CPU (TC-276): se fallisce, alternativa di 02/16 prima di T-31b.
  - Le prove su dispositivo dipendono da Andrea: si preparano qui e si va avanti con T-10…T-23, che non ne dipendono.

## T-10 Anagrafiche: operatori e certificazioni

- **Leggi**: 09 A-05, A-06 (Scheda), A-13 (Utenti), 08 M-28, 15 (Accesso).
- **Produce**: Edge Functions `invite-user`, `set-user-active` e `reset-mfa`, trigger `audit_master_data` e `guard_profile_update`.
- **Fatto quando** (docs/14): creare, modificare, disattivare un operatore; certificazioni con scadenza; chip colorati corretti; TC-113, TC-115; azzerare l'MFA di un altro admin funziona e sul proprio è rifiutato.
- **Test automatici** (13): db: TC-113, TC-115, TC-285, TC-286 · edge: TC-115, TC-282, TC-283, TC-284 · e2e-admin: TC-89c, TC-287, TC-289 · unit: TC-288 · pwa: TC-290, TC-422
- **Dipende da**: T-03, T-04, T-07. Edge Functions servite in CI (`supabase functions serve`).
- **Rischi e come verificarli presto**:
  - invite-user deve annullare l'utente Auth se il profilo fallisce (TC-282): provare il ramo d'errore, non solo quello buono.

## T-11 Cani e binomi

- **Leggi**: 05 R-80, R-81; 09 A-07.
- **Produce**: `set_dog_status`.
- **Fatto quando** (docs/14): stato cambiato, cane personale unico per proprietario, conferma "diventerà un cane del pool".
- **Test automatici** (3): e2e-admin: TC-87, TC-292 · db: TC-291
- **Dipende da**: T-10.
- **Rischi e come verificarli presto**:
  - Cane personale unico per proprietario: vincolo nel database, non solo nel modulo.

## T-12 Progetti e impostazioni

- **Leggi**: 09 A-13, 10 (Radius schema).
- **Produce**: Progetti con mappa Leaflet e raggio (D-25), tipi e requisiti, parametri.
- **Fatto quando** (docs/14): nuovo progetto crea anche il canale chat del progetto; la mappa mostra il punto e il cerchio del raggio; il pannello non chiama servizi esterni oltre a Supabase e alle tile di OpenStreetMap.
- **Test automatici** (4): db: TC-293 · e2e-admin: TC-294, TC-295, TC-428
- **Dipende da**: T-07, T-03.
- **Rischi e come verificarli presto**:
  - Mappa Leaflet: niente servizi esterni oltre a Supabase e alle tile OSM (CSP). Il test conta le richieste di rete.

## T-13 Avvisi e salvataggio turni (server)

- **Leggi**: 05 R-10…R-17; 07 `check_conflicts`, `save_shift`, `delete_shift`.
- **Produce**: `fn_conflicts` in SQL identica a `conflicts()` in TS.
- **Fatto quando** (docs/14): TC-39, TC-40, TC-98, TC-99 e un test che confronta SQL e TS sugli stessi 10 casi.
- **Test automatici** (12): db: TC-39, TC-40, TC-98, TC-99, TC-297, TC-298, TC-299, TC-300, TC-301, TC-302 · integ: TC-296 · unit: TC-303
- **Dipende da**: T-05 (`conflicts()`), T-04.
- **Rischi e come verificarli presto**:
  - SQL e TS devono dare lo stesso risultato sui 10 casi (TC-296): un fuso orario sbagliato rompe solo i turni oltre la mezzanotte.

## T-14 Calendario admin

- **Leggi**: 09 A-02, A-03, A-04..
- **Fatto quando** (docs/14): TC-81, TC-82; vista per operatore e settimana come nel canvas; turni oltre la mezzanotte corretti.
- **Test automatici** (6): e2e-admin: TC-81, TC-82, TC-304, TC-305, TC-307 · unit: TC-306
- **Dipende da**: T-13, T-07.
- **Rischi e come verificarli presto**:
  - `layoutDay` come nel mockup: confrontarlo con la funzione del mockup sugli stessi eventi.

## T-15 Pianifica e scheda turno su telefono

- **Leggi**: 08 M-02, M-03, M-23, M-24..
- **Fatto quando** (docs/14): un admin crea un turno dal telefono con avvisi; l'operatore vede il turno e la scheda; la gestione compare solo a chi può.
- **Test automatici** (4): pwa: TC-308, TC-309, TC-310 · unit: TC-311
- **Dipende da**: T-13, T-06.
- **Rischi e come verificarli presto**:
  - La gestione deve comparire solo a chi può: provare con operatore, TL e admin.

## T-16 Timbratura online

- **Leggi**: 05 R-20…R-27; 07 `punch_in`, `start_break`, `end_break`; 08 M-05, M-06; 12 Posizione..
- **Fatto quando** (docs/14): TC-23, TC-24, TC-27, TC-28, TC-60, TC-61 (fino a Riprendi), TC-63.
- **Test automatici** (19): db: TC-23, TC-24, TC-27, TC-28, TC-102, TC-312, TC-313, TC-314, TC-315, TC-316, TC-317, TC-318, TC-319, TC-320 · maestro: TC-60, TC-61a, TC-63 · pwa: TC-60, TC-61a, TC-63, TC-321 · unit: TC-322
- **Dipende da**: T-13, T-06.
- **Rischi e come verificarli presto**:
  - Posizione: timeout 8 s e riuso della lettura recente (TC-322). Nei test la posizione è finta: verificarla su un telefono vero in MAN-01.

## T-17 Coda offline

- **Leggi**: 12 tutto; 05 R-26..
- **Fatto quando** (docs/14): TC-25, TC-26, TC-62, TC-62b, TC-90, TC-91, TC-92, TC-116. Uccidere l'app con azioni in coda e riaprirla: niente si perde.
- **Test automatici** (17): db: TC-25, TC-26, TC-90, TC-91, TC-92, TC-116, TC-323, TC-324 · maestro: TC-62, TC-62b, TC-331 · pwa: TC-62, TC-62b, TC-330 · unit: TC-325, TC-326, TC-327, TC-328, TC-329
- **Dipende da**: T-16.
- **Rischi e come verificarli presto**:
  - Coda offline: ordine, backoff e `failed_ops` sono la parte più delicata; i test unit con lo store in memoria vanno fatti per primi.
  - IndexedDB su Safari iOS: `navigator.storage.persist` può mancare (TC-329).

## T-18 Fine turno e conferma del TL

- **Leggi**: 05 R-30; 06 Timbratura; 07 `request_end`, `cancel_end_request`, `confirm_end`, `deny_end`; 08 M-07, M-09..
- **Fatto quando** (docs/14): TC-29, TC-30, TC-31, TC-61 completo.
- **Test automatici** (9): db: TC-29, TC-30, TC-31, TC-332, TC-333, TC-334 · maestro: TC-61 · pwa: TC-61, TC-335, TC-336
- **Dipende da**: T-17.
- **Rischi e come verificarli presto**:
  - Conferma del TL e app chiusa: la notifica arriva solo con T-24; qui si prova con l'app aperta.

## T-19 Servizio: fuori zona, trasferimento, chiusura, report

- **Leggi**: 05 R-31…R-36; 07 `resolve_out_of_zone`, `transfer_team_leader`, `close_service`, `save_service_report`, `service_summary`, `my_shift_report`; 08 M-08…M-12..
- **Fatto quando** (docs/14): TC-32…TC-36, TC-93…TC-95, TC-110, TC-112, TC-64, TC-65, TC-72. Aggiornamento in tempo reale della scheda Servizio su due telefoni.
- **Test automatici** (22): db: TC-32, TC-33, TC-34, TC-35, TC-36, TC-93, TC-94, TC-95, TC-110, TC-112, TC-337, TC-338, TC-339, TC-340, TC-341 · maestro: TC-64, TC-65, TC-72 · pwa: TC-64, TC-65, TC-72, TC-343, TC-344, TC-345, TC-346
- **Dipende da**: T-18.
- **Rischi e come verificarli presto**:
  - Tempo reale su due telefoni (TC-343): Realtime e RLS insieme; provarlo presto con due contesti Playwright.

## T-20 Ferie

- **Leggi**: 05 R-50…R-52; 08 M-19, M-25; 09 A-08..
- **Fatto quando** (docs/14): richiesta, approvazione, ferie nel calendario e avviso `leave` in pianificazione; TC-111, TC-89 (annullamento di ferie approvate da parte di un admin).
- **Test automatici** (7): db: TC-111, TC-347, TC-348, TC-349 · e2e-admin: TC-89, TC-350 · pwa: TC-351
- **Dipende da**: T-15, T-14.
- **Rischi e come verificarli presto**:
  - Ferie approvate annullate da un admin (TC-89): avviso `leave` in pianificazione.

## T-21 Cambio turno

- **Leggi**: 05 R-60…R-65; 07 cambi; 08 M-02, M-04..
- **Fatto quando** (docs/14): TC-41, TC-42, TC-43, TC-100, TC-101, TC-123, TC-68.
- **Test automatici** (12): db: TC-41, TC-42, TC-43, TC-100, TC-101, TC-123, TC-352, TC-353, TC-354, TC-355 · maestro: TC-68 · pwa: TC-68, TC-356
- **Dipende da**: T-15, T-20.
- **Rischi e come verificarli presto**:
  - Cambio con candidati: conflitti e ferie entrano nella lista candidati (R-60…R-65).

## T-22 Ore, correzioni, chiusura mese

- **Leggi**: 05 R-40…R-42; 07 `correct_time_entry`, `close_month`, `reopen_month`, `hours_report`; 08 M-27; 09 A-09..
- **Fatto quando** (docs/14): TC-37, TC-38, TC-83, TC-84, TC-119 (servizio mai aperto in A-09 e M-27).
- **Test automatici** (11): db: TC-37, TC-38, TC-119, TC-357, TC-358, TC-359, TC-360 · e2e-admin: TC-83, TC-84, TC-362 · pwa: TC-361
- **Dipende da**: T-19.
- **Rischi e come verificarli presto**:
  - Mese chiuso: ogni RPC di correzione deve rifiutare; il test TC-37/TC-38 copre i bordi del mese in ora di Roma.

## T-23 Report ed export ore

- **Leggi**: 09 A-11, A-06 (Ore e report); 07 `export-hours`..
- **Fatto quando** (docs/14): TC-86, TC-88. Il PDF ha intestazione, periodo, tabella e totali. L'export di un mese intero scrive `hours.exported` nel registro (R-95).
- **Test automatici** (4): e2e-admin: TC-86, TC-88, TC-364 · edge: TC-363
- **Dipende da**: T-22. pdf-lib in Edge (vedi esito T-08).
- **Rischi e come verificarli presto**:
  - Excel di export: struttura verificata con exceljs nel test; i totali in centesimi interi.

## T-24 Notifiche push

- **Leggi**: 11 tutto; 07 `push`, `register_push_token`, `mark_notifications_read`; 08 M-21; 02 (Rilascio: progetto Firebase e chiave FCM)..
- **Fatto quando** (docs/14): ogni `kind` della tabella arriva sul telefono con il testo giusto e il tocco apre la schermata giusta, sull'APK (FCM) e sulla PWA (`data.url`, anche con l'app chiusa).
- **Test automatici** (10): db: TC-103, TC-367, TC-368, TC-369, TC-370 · unit: TC-365 · edge: TC-366 · pwa: TC-371, TC-372, TC-373
- **Prove manuali** (1): TC-374*
- **Dipende da**: T-08 (esito Web Push e FCM), T-06. Accessi Expo/EAS e Firebase. Prova di Andrea TC-374. Accessi chiesti dai test: android, iphone, firebase.
- **Rischi e come verificarli presto**:
  - Service worker e push sulla PWA: in CI solo in Chromium (WebKit non ha push in Playwright), su iPhone vero con TC-374.
  - Token non validi da cancellare: provato con il servizio finto (TC-366).

## T-25 Promemoria e job

- **Leggi**: 11 Job; 05 R-33, R-82..
- **Fatto quando** (docs/14): TC-50, TC-104, TC-120, TC-121; scadenze certificazioni a 30, 7, 0 giorni.
- **Test automatici** (10): db: TC-50, TC-104, TC-120, TC-121, TC-375, TC-427, TC-376, TC-377, TC-423 · pwa: TC-378
- **Dipende da**: T-24.
- **Rischi e come verificarli presto**:
  - Job con `app_now()`: si fanno girare spostando l'orologio del database, mai aspettando.

## T-26 Registro e cronologia

- **Leggi**: 05 R-90, R-91; 09 A-12..
- **Fatto quando** (docs/14): ogni azione della tabella R-90 compare con il testo giusto nella cronologia del turno e nel Registro.
- **Test automatici** (3): db: TC-379 · unit: TC-380 · e2e-admin: TC-381
- **Dipende da**: T-10…T-25 (il registro raccoglie le loro azioni).
- **Rischi e come verificarli presto**:
  - Ogni azione di R-90 con il suo testo: `auditText` deve coprire tutta la tabella.

## T-30 Spese: nuova spesa e nota mensile

- **Leggi**: 05 R-70…R-74; 07 spese; 08 M-13, M-14, M-15; 12 (coda per `add_expense`)..
- **Fatto quando** (docs/14): TC-44, TC-45, TC-59, TC-66, TC-67, TC-97, TC-122. Spesa offline con foto arriva al ritorno della rete, nel mese in cui è stata fatta.
- **Test automatici** (14): db: TC-44, TC-45, TC-97, TC-122, TC-383, TC-384, TC-385, TC-386 · maestro: TC-66, TC-67 · pwa: TC-66, TC-67, TC-388, TC-389, TC-390 · unit: TC-387
- **Dipende da**: T-17 (coda), T-06.
- **Rischi e come verificarli presto**:
  - Compressione dello scontrino nel telefono (niente immagini nelle Edge Functions): 1600 px, qualità 0.7, mese della spesa non dell'invio.

## T-31 Spese: approvazione, solleciti, export

- **Leggi**: 05 R-75…R-77; 08 M-25, M-26; 09 A-10; 07 `export-expenses`.
- **Produce**: Solleciti tolti da D-68.
- **Fatto quando** (docs/14): TC-46, TC-47, TC-48, TC-96, TC-85.
- **Test automatici** (11): db: TC-46, TC-47, TC-48, TC-96, TC-391, TC-392, TC-393 · e2e-admin: TC-85, TC-396 · edge: TC-394 · pwa: TC-395
- **Dipende da**: T-30, T-23 (export).
- **Rischi e come verificarli presto**:
  - Nessun URL firmato negli export (TC-394).

## T-31b Archivio scontrini e spazio

- **Leggi**: 05 R-78, R-79; 04 (trigger `archive_on_approve`); 07 `archive-expense-report`, `purge-receipts`, `storage_status`; 09 A-10 (Archivio); 02 (Rilascio: backup); 15 (Conservazione, Backup e ripristino)..
- **Fatto quando** (docs/14): TC-106…TC-109c, TC-89b; banner che ricompare a ogni apertura e si chiude con la X; backup notturno di database **e file** cifrato su R2, con `archive_backed_up_at` e la riga `backup` in `job_runs`; un ripristino di prova riuscito. Prima di attivare la cancellazione in produzione: PDF di prova approvato dal commercialista (D-23).
- **Test automatici** (19): edge: TC-106, TC-107, TC-107b, TC-108, TC-398, TC-439 · db: TC-109, TC-109b, TC-109c, TC-397, TC-399, TC-438, TC-401 · e2e-admin: TC-89b, TC-400 · pwa: TC-400 · unit: TC-402 · build: TC-403 · ci: TC-404, TC-405*
- **Dipende da**: T-31, T-08 (PDF). Accessi R2 e chiave age, Supabase staging (TC-281, TC-405). Accessi chiesti dai test: r2, supabase-staging.
- **Rischi e come verificarli presto**:
  - Cancellazione degli scontrini solo dopo PDF scaricato **e** backup su R2 (TC-107, TC-107b).
  - In produzione la cancellazione si attiva solo dopo il PDF di prova approvato dal commercialista (D-23): lo chiedo ad Andrea.

## T-32 Chat

- **Leggi**: 08 M-16, M-17; 04 trigger chat; 11 `chat_message`..
- **Fatto quando** (docs/14): TC-56, TC-101; messaggi in tempo reale, Annunci solo admin, canale progetto con membri calcolati da `is_channel_member`, niente push con il canale aperto.
- **Test automatici** (4): db: TC-406, TC-407, TC-408 · pwa: TC-409
- **Dipende da**: T-24, T-12 (canali di progetto).
- **Rischi e come verificarli presto**:
  - Niente push con il canale aperto: serve sapere quale canale è aperto sul telefono.

## T-33 SOS

- **Leggi**: 05 R-85; 06 SOS; 08 M-22, M-22b; 07 `send_sos`, `resolve_sos`..
- **Fatto quando** (docs/14): TC-69, TC-71, TC-117; notifica critica a TL e admin; dalla notifica si apre M-22b con posizione, **Apri in Mappe** e **Gestito**.
- **Test automatici** (25): build: TC-440, TC-443, TC-451 · db: TC-117, TC-410, TC-411, TC-429, TC-431, TC-433, TC-434, TC-441, TC-448 · maestro: TC-69, TC-71, TC-445, TC-446, TC-447 · pwa: TC-69, TC-71, TC-412, TC-430, TC-432, TC-435, TC-442 · unit: TC-444, TC-450 · edge: TC-449
- **Prove manuali** (2): TC-452*, TC-453*
- **Dipende da**: T-24, T-19. Accessi chiesti dai test: android, iphone, cloudflare.
- **Rischi e come verificarli presto**:
  - Notifica critica: su Android canale ad alta priorità; su iPhone la PWA non ha notifiche critiche (si verifica in MAN-01).

## T-34 Rifiniture e accessibilità

- **Leggi**: 10 Adattamento; 13 Prima del rilascio..
- **Fatto quando** (docs/14): la lista manuale di 13 è tutta spuntata.
- **Test automatici** (3): pwa: TC-413, TC-414, TC-415
- **Prove manuali** (13): MAN-01, MAN-02, MAN-03, MAN-04, MAN-05, MAN-06, MAN-07, MAN-08, MAN-09, MAN-10, MAN-11, MAN-12, MAN-13
- **Dipende da**: tutti i ticket delle schermate. Prove di Andrea MAN-01…MAN-13.
- **Rischi e come verificarli presto**:
  - Le prove manuali richiedono Andrea e più telefoni: preparare la lista con link di staging pronti.

## T-35 Conservazione e privacy

- **Leggi**: 15; 05 R-95..
- **Fatto quando** (docs/14): job di conservazione testato su dati finti vecchi (TC-114); export dei dati di una persona.
- **Test automatici** (3): db: TC-114, TC-416, TC-417
- **Dipende da**: T-26, T-31b.
- **Rischi e come verificarli presto**:
  - Conservazione su dati finti vecchi: mai sui dati veri.

## T-36 Distribuzione

- **Leggi**: 02 (Ambienti, Rilascio, Limiti), 15 (Backup e ripristino), 16 (D-02, D-03, D-22, D-24, D-27).
- **Produce**: Prima di tutto: il sottodominio dell'account Cloudflare è quello scelto in T-07 e i Worker di produzione si chiamano `ephorax-app` ed `ephorax-admin` (D-24). Progetti Supabase staging e produzione con Redirect URLs e SMTP personalizzato (D-27); Worker di staging e produzione per pannello e PWA; GitHub Actions per il deploy (main → staging, tag → produzione) e per il backup notturno; EAS Build APK con FCM e pagina "Scarica per Android" nella PWA.
- **Fatto quando** (docs/14): un operatore Android installa l'APK dal link e riceve una push, un operatore iPhone installa la PWA dalla schermata Home e riceve una notifica, un admin entra nel pannello di produzione, un invito arriva a una casella Gmail, il primo backup notturno di produzione è su R2. Tutto sugli indirizzi `*.workers.dev` di D-24, senza toccare il DNS di k9pro.it.
- **Test automatici** (3): build: TC-418, TC-421 · maestro: TC-420
- **Prove manuali** (1): TC-419*
- **Dipende da**: tutti. Accessi di produzione e il sì di Andrea per ogni passo in produzione (tag `v*`, inviti, link dell'APK). Accessi chiesti dai test: produzione, andrea.
- **Rischi e come verificarli presto**:
  - Tutto si prova su staging; i passi di produzione vanno in `CONSEGNA.md` e si fanno solo su richiesta di Andrea.
  - EAS Build ha build gratuite limitate: una build di staging e una di produzione, non di più.

`*` = richiede un accesso esterno o Andrea (vedi `PER-ANDREA.md`); fuori dal gate finché non c'è.
