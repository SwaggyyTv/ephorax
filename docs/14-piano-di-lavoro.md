# 14 · Piano di lavoro

Ticket in ordine. **Fai un ticket alla volta, nell'ordine.** Ogni ticket dice cosa leggere, cosa produrre e quando è finito. Non iniziare il successivo se i test del precedente non passano. Un commit per ticket: `T-xx: titolo`.

Stima indicativa per una persona: **Fase 1** 6–8 settimane, **Fase 2** 3–4 settimane.

---

## Fase 0 · Fondamenta

**T-01 Repository e strumenti**
Leggi: 02. Crea il monorepo come da struttura, pnpm, Turborepo, TypeScript strict, ESLint, Prettier, `packages/config`. Script `dev`, `lint`, `typecheck`, `test`.
Fatto quando: `pnpm lint && pnpm typecheck` passano su repo vuoto; CI GitHub Actions verde (con la build statica del pannello vuoto, `output: 'export'`, e l'export web della PWA).

**T-02 Supabase locale e schema**
Leggi: 04. `supabase init`, copia `0001_schema.sql` con i trigger di integrità, `supabase start`, `pnpm db:reset`. Aggiungi `app_now()` con la guardia `app.test_mode` (vedi 07, 13). Genera i tipi in `packages/shared`.
Fatto quando: tutte le tabelle esistono, i valori iniziali ci sono, `pnpm db:types` produce `db.types.ts`.

**T-03 RLS e funzioni di supporto**
Leggi: 03. `0002_rls.sql` con le funzioni `auth_role`, `is_admin`, ecc. e le policy della tabella. Bucket `receipts` con le sue policy.
Fatto quando: TC-20, TC-21, TC-22, TC-51…TC-59 e un test "RLS attiva su ogni tabella" passano, più un test che nessuna funzione di `public` è eseguibile da `anon`.

**T-04 Dati di esempio**
Leggi: 04 (Dati di esempio), mockup `seed()`. `supabase/seed.sql` con utenti Auth, profili, cani, progetti, turni, timbrature, ferie, spese, chat.
Fatto quando: `pnpm db:reset` carica tutto e i numeri coincidono col mockup (8 turni, 11 timbrature, 6 spese).

**T-05 Pacchetti condivisi**
Leggi: 05 (R-02, R-04, R-11, R-22), 10. `packages/shared/src/rules` (`workMinutes`, `breakMinutes`, `inZone`, `haversine`, `conflicts`, formattatori), `packages/tokens`, i18n `it.json` (solo italiano nel primo rilascio, D-13) con tutte le stringhe di 08, 09, 11 e gli errori di 07.
Fatto quando: TC-01…TC-10 passano.

**T-06 Scheletro app mobile**
Leggi: 02, 08 (Navigazione), 10. Expo con Expo Router, client Supabase, TanStack Query, tema chiaro/scuro dai token, componenti base (Button, Card, GroupedList, Chip, Sheet, Toast, TabBar iOS e Android), aree sicure, M-01 Login.
Fatto quando: login con un utente del seed, si vedono le 5 schede giuste per operatore, TL e admin (con selettore Sezione in Altro), **sia su Android sia nella PWA** (`expo export --platform web`, manifest, service worker, M-00).

**T-07 Scheletro pannello admin**
Leggi: 02 (Hosting web, Rilascio, Ambienti), 09 (Struttura comune), 10, 15 (MFA, intestazioni), 16 (D-24). Prima del primo deploy si sceglie il sottodominio dell'account Cloudflare (D-24): vale anche per la produzione e non si cambia più. Next.js con `output: 'export'`, `images.unoptimized`, `wrangler.jsonc` (Worker di soli asset) e `public/_headers` fin dall'inizio, barra laterale, login con MFA, blocco operatori, token CSS. Nessuna funzione che richieda un server (middleware, route handler, server actions, rotte dinamiche).
Fatto quando: TC-80 passa; un admin entra e vede tutte le voci, anche con `pnpm --filter admin preview` (sito statico con le intestazioni) e sull'indirizzo `ephorax-admin-staging.<account>.workers.dev`.

**T-08 Prove tecniche** (prima di scrivere le funzioni vere)
Leggi: 02 (Limiti dei piani gratuiti, Rilascio), 11, 15 (Backup e ripristino). Prototipi da buttare, uno per ogni punto che sulla carta non si può verificare:
1. PWA su un **iPhone reale** installata dalla schermata Home: permesso notifiche, Web Push mandata da una Edge Function con `web-push` (se non gira nel runtime Deno, con una libreria basata su Web Crypto), tocco che apre `/turni/{id}`;
2. APK con push via Expo e FCM (progetto Firebase, chiave caricata su EAS);
3. PDF di 30 scontrini da 1600 px con pdf-lib in una Edge Function: CPU sotto 1 s (metà del limite), memoria e dimensione del file;
4. pannello statico su Workers con `_headers`: intestazioni presenti e nessun errore CSP;
5. email di invito e reset dall'SMTP di Aruba verso Gmail e Outlook, non nello spam;
6. backup notturno completo (database in tre file e file su R2, cifrati) e ripristino su un progetto vuoto.
Fatto quando: le sei prove riescono e i numeri misurati (CPU, dimensioni, tempi) sono scritti in `02`, Limiti dei piani gratuiti. Se una prova fallisce, si sceglie l'alternativa indicata in `02` o in `16` prima di andare avanti.

## Fase 1 · Il cuore

**T-10 Anagrafiche: operatori e certificazioni**
Leggi: 09 A-05, A-06 (Scheda), A-13 (Utenti), 08 M-28, 15 (Accesso). Edge Functions `invite-user`, `set-user-active` e `reset-mfa`, trigger `audit_master_data` e `guard_profile_update`.
Fatto quando: creare, modificare, disattivare un operatore; certificazioni con scadenza; chip colorati corretti; TC-113, TC-115; azzerare l'MFA di un altro admin funziona e sul proprio è rifiutato.

**T-11 Cani e binomi**
Leggi: 05 R-80, R-81; 09 A-07. `set_dog_status`.
Fatto quando: stato cambiato, cane personale unico per proprietario, conferma "diventerà un cane del pool".

**T-12 Progetti e impostazioni**
Leggi: 09 A-13, 10 (Radius schema). Progetti con mappa Leaflet e raggio (D-25), tipi e requisiti, parametri.
Fatto quando: nuovo progetto crea anche il canale chat del progetto; la mappa mostra il punto e il cerchio del raggio; il pannello non chiama servizi esterni oltre a Supabase e alle tile di OpenStreetMap.

**T-13 Avvisi e salvataggio turni (server)**
Leggi: 05 R-10…R-17; 07 `check_conflicts`, `save_shift`, `delete_shift`. `fn_conflicts` in SQL identica a `conflicts()` in TS.
Fatto quando: TC-39, TC-40, TC-98, TC-99 e un test che confronta SQL e TS sugli stessi 10 casi.

**T-14 Calendario admin**
Leggi: 09 A-02, A-03, A-04.
Fatto quando: TC-81, TC-82; vista per operatore e settimana come nel canvas; turni oltre la mezzanotte corretti.

**T-15 Pianifica e scheda turno su telefono**
Leggi: 08 M-02, M-03, M-23, M-24.
Fatto quando: un admin crea un turno dal telefono con avvisi; l'operatore vede il turno e la scheda; la gestione compare solo a chi può.

**T-16 Timbratura online**
Leggi: 05 R-20…R-27; 07 `punch_in`, `start_break`, `end_break`; 08 M-05, M-06; 12 Posizione.
Fatto quando: TC-23, TC-24, TC-27, TC-28, TC-60, TC-61 (fino a Riprendi), TC-63.

**T-17 Coda offline**
Leggi: 12 tutto; 05 R-26.
Fatto quando: TC-25, TC-26, TC-62, TC-62b, TC-90, TC-91, TC-92, TC-116. Uccidere l'app con azioni in coda e riaprirla: niente si perde.

**T-18 Fine turno e conferma del TL**
Leggi: 05 R-30; 06 Timbratura; 07 `request_end`, `cancel_end_request`, `confirm_end`, `deny_end`; 08 M-07, M-09.
Fatto quando: TC-29, TC-30, TC-31, TC-61 completo.

**T-19 Servizio: fuori zona, trasferimento, chiusura, report**
Leggi: 05 R-31…R-36; 07 `resolve_out_of_zone`, `transfer_team_leader`, `close_service`, `save_service_report`, `service_summary`, `my_shift_report`; 08 M-08…M-12.
Fatto quando: TC-32…TC-36, TC-93…TC-95, TC-110, TC-112, TC-64, TC-65, TC-72. Aggiornamento in tempo reale della scheda Servizio su due telefoni.

**T-20 Ferie**
Leggi: 05 R-50…R-52; 08 M-19, M-25; 09 A-08.
Fatto quando: richiesta, approvazione, ferie nel calendario e avviso `leave` in pianificazione; TC-111, TC-89 (annullamento di ferie approvate da parte di un admin).

**T-21 Cambio turno**
Leggi: 05 R-60…R-65; 07 cambi; 08 M-02, M-04.
Fatto quando: TC-41, TC-42, TC-43, TC-100, TC-101, TC-123, TC-68.

**T-22 Ore, correzioni, chiusura mese**
Leggi: 05 R-40…R-42; 07 `correct_time_entry`, `close_month`, `reopen_month`, `hours_report`; 08 M-27; 09 A-09.
Fatto quando: TC-37, TC-38, TC-83, TC-84, TC-119 (servizio mai aperto in A-09 e M-27).

**T-23 Report ed export ore**
Leggi: 09 A-11, A-06 (Ore e report); 07 `export-hours`.
Fatto quando: TC-86, TC-88. Il PDF ha intestazione, periodo, tabella e totali. L'export di un mese intero scrive `hours.exported` nel registro (R-95).

**T-24 Notifiche push**
Leggi: 11 tutto; 07 `push`, `register_push_token`, `mark_notifications_read`; 08 M-21; 02 (Rilascio: progetto Firebase e chiave FCM).
Fatto quando: ogni `kind` della tabella arriva sul telefono con il testo giusto e il tocco apre la schermata giusta, sull'APK (FCM) e sulla PWA (`data.url`, anche con l'app chiusa).

**T-25 Promemoria e job**
Leggi: 11 Job; 05 R-33, R-82.
Fatto quando: TC-50, TC-104, TC-120, TC-121; scadenze certificazioni a 30, 7, 0 giorni.

**T-26 Registro e cronologia**
Leggi: 05 R-90, R-91; 09 A-12.
Fatto quando: ogni azione della tabella R-90 compare con il testo giusto nella cronologia del turno e nel Registro.

## Fase 2 · Costi e comunicazione

**T-30 Spese: nuova spesa e nota mensile**
Leggi: 05 R-70…R-74; 07 spese; 08 M-13, M-14, M-15; 12 (coda per `add_expense`).
Fatto quando: TC-44, TC-45, TC-59, TC-66, TC-67, TC-97, TC-122. Spesa offline con foto arriva al ritorno della rete, nel mese in cui è stata fatta.

**T-31 Spese: approvazione, solleciti, export**
Leggi: 05 R-75…R-77; 08 M-25, M-26; 09 A-10; 07 `export-expenses`, `job_expense_reminder()`.
Fatto quando: TC-46, TC-47, TC-48, TC-96, TC-85.

**T-31b Archivio scontrini e spazio**
Leggi: 05 R-78, R-79; 04 (trigger `archive_on_approve`); 07 `archive-expense-report`, `purge-receipts`, `storage_status`; 09 A-10 (Archivio); 02 (Rilascio: backup); 15 (Conservazione, Backup e ripristino).
Fatto quando: TC-106…TC-109c, TC-89b; banner che ricompare a ogni apertura e si chiude con la X; backup notturno di database **e file** cifrato su R2, con `archive_backed_up_at` e la riga `backup` in `job_runs`; un ripristino di prova riuscito. Prima di attivare la cancellazione in produzione: PDF di prova approvato dal commercialista (D-23).

**T-32 Chat**
Leggi: 08 M-16, M-17; 04 trigger chat; 11 `chat_message`.
Fatto quando: TC-56, TC-101; messaggi in tempo reale, Annunci solo admin, canale progetto con membri calcolati da `is_channel_member`, niente push con il canale aperto.

**T-33 SOS**
Leggi: 05 R-85; 06 SOS; 08 M-22, M-22b; 07 `send_sos`, `resolve_sos`.
Fatto quando: TC-69, TC-71, TC-117; notifica critica a TL e admin; dalla notifica si apre M-22b con posizione, **Apri in Mappe** e **Gestito**.

**T-34 Rifiniture e accessibilità**
Leggi: 10 Adattamento; 13 Prima del rilascio.
Fatto quando: la lista manuale di 13 è tutta spuntata.

**T-35 Conservazione e privacy**
Leggi: 15; 05 R-95.
Fatto quando: job di conservazione testato su dati finti vecchi (TC-114); export dei dati di una persona.

**T-36 Distribuzione**
Leggi: 02 (Ambienti, Rilascio, Limiti), 15 (Backup e ripristino), 16 (D-02, D-03, D-22, D-24, D-27). Prima di tutto: il sottodominio dell'account Cloudflare è quello scelto in T-07 e i Worker di produzione si chiamano `ephorax-app` ed `ephorax-admin` (D-24). Progetti Supabase staging e produzione con Redirect URLs e SMTP personalizzato (D-27); Worker di staging e produzione per pannello e PWA; GitHub Actions per il deploy (main → staging, tag → produzione) e per il backup notturno; EAS Build APK con FCM e pagina "Scarica per Android" nella PWA.
Fatto quando: un operatore Android installa l'APK dal link e riceve una push, un operatore iPhone installa la PWA dalla schermata Home e riceve una notifica, un admin entra nel pannello di produzione, un invito arriva a una casella Gmail, il primo backup notturno di produzione è su R2. Tutto sugli indirizzi `*.workers.dev` di D-24, senza toccare il DNS di k9pro.it.

## Fase 3 · Estensioni (non specificate in dettaglio)

- Preferenze e disponibilità di turno visibili in pianificazione.
- Modelli di turno ricorrenti.
- App training K9: pedigree, salute, dieta, livelli, veterinario.

Prima di iniziarle serve un nuovo documento di specifica.
