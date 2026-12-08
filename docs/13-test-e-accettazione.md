# 13 · Test e criteri di accettazione

Un ticket è finito solo quando i suoi casi qui sotto passano. Formato: **Dato / Quando / Allora**. I codici `TC-xx` vanno nel nome del test.

Dati di partenza: `supabase/seed.sql` (vedi `04-modello-dati.md`), "adesso" = giovedì 26 novembre 2026, **07:40** Europe/Rome. Nei test SQL fissare l'ora con una funzione `app_now()` che di default restituisce `now()` e, solo se il database ha `app.test_mode = 'on'`, legge `current_setting('app.now')`. **Tutte le RPC usano `app_now()`, mai `now()` direttamente.** Quando un caso richiede un'altra ora, la colonna "Dato" la indica.

## Unit (Vitest, `packages/shared`)

| ID | Caso |
|---|---|
| TC-01 | `workMinutes`: entrata 07:28, pausa 13:00–13:30, uscita 19:41 → 703 min |
| TC-02 | `workMinutes` con pausa aperta e `now` 13:10 → conta fino a 13:00 |
| TC-03 | `inZone`: distanza 160, raggio 150, accuratezza 20 → in zona (tolleranza 20) |
| TC-04 | `inZone`: distanza 220, raggio 150, accuratezza 200 → fuori zona (tolleranza max 50) |
| TC-05 | `conflicts`: Luca su VIP-B Lun 05:30–19:00 e nuovo turno Lun 14:00–22:00 → `overlap` |
| TC-06 | `conflicts`: fine 19:30, nuovo inizio giorno dopo 05:00 → `rest` |
| TC-07 | `conflicts`: Luca, porto d'armi scade tra 4 giorni, turno escort domani → `cert_expiring` (info, non contato) |
| TC-08 | `conflicts`: Max assegnato a Davide → `dog_owned_by_other` |
| TC-09 | `conflicts`: turno K9 senza cani → `k9_without_dog` |
| TC-10 | formattazione: 703 min → `11 h 43` e `11:43`; 3850 cent → `38,50 €` |

## Database (pgTAP, `supabase/tests`)

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-20 | operatore Davide | legge `time_entries` | vede solo le sue |
| TC-21 | Giulia TL di s3 | legge `time_entries` di s3 | vede tutte quelle di s3 |
| TC-22 | operatore | chiama `save_shift` | `FORBIDDEN` |
| TC-23 | adesso = ven 27 07:00, s4 non aperto, Luca non TL | `punch_in` su s4 | `SERVICE_NOT_OPEN` |
| TC-24 | adesso = ven 27 07:00, Giulia TL di s4 | `punch_in` su s4 | `service_status = 'open'`, notifica `service_opened` agli altri |
| TC-25 | stesso `client_op_id` | `punch_in` due volte | una sola riga, stesso risultato |
| TC-26 | `device_now` 10 min avanti | `punch_in` | `clock_skew_flag = true`, notifica admin |
| TC-27 | posizione a 480 m, `p_confirm_out_of_zone = false`, online | `punch_in` | errore `VALIDATION` con `out_of_zone` |
| TC-28 | come sopra con conferma | `punch_in` | `out_of_zone = true`, notifica al TL |
| TC-29 | Marco in servizio | `request_end` | `end_requested_at` valorizzato, `clock_out_at` null, notifica TL |
| TC-30 | richiesta di Marco | Giulia `confirm_end` | `clock_out_at = end_requested_at`, pausa chiusa |
| TC-31 | richiesta di Marco | Giulia `deny_end` | `end_requested_at` null, notifica `end_denied` |
| TC-32 | Giulia TL con altri in servizio | `request_end` | `INVALID_STATE` |
| TC-33 | Giulia TL | `transfer_team_leader` a Marco | Marco TL, Giulia uscita, notifica admin |
| TC-34 | 3 in servizio, selezionati 2 | `close_service` | 2 chiusi `closed_by = team_leader`, servizio ancora `open` |
| TC-35 | Luca fuori zona | Giulia `resolve_out_of_zone(arrival_corrected, 07:35)` | solo `clock_in_at` cambiato, flag tolto, registro |
| TC-36 | arrivo nel futuro | `resolve_out_of_zone` | `FUTURE_TIME` |
| TC-37 | mese chiuso | `correct_time_entry` | `MONTH_CLOSED` |
| TC-38 | timbratura aperta nel mese | `close_month` | `OPEN_ENTRIES` |
| TC-39 | turno con avvisi, `p_force = false` | `save_shift` | `CONFLICTS` |
| TC-40 | come sopra, `p_force = true` | `save_shift` | salvato, `audit_log` `shift.forced` |
| TC-41 | Marco con Max su turno futuro | `request_swap` | `SWAP_BLOCKED` (cane personale) |
| TC-42 | Davide K9 con Zeus del pool, candidato Luca non K9 | `swap_candidates` | Luca bloccato "Non ha la certificazione K9" |
| TC-43 | cambio accettato | `respond_swap(true)` | assegnazione passata, Zeus resta sul turno, notifiche TL e admin |
| TC-44 | Marco con timbratura aperta su s3 | `add_expense` con `p_project_id` di un altro progetto | spesa collegata al turno attivo e al suo progetto |
| TC-45 | nota inviata | `add_expense` | `REPORT_LOCKED` |
| TC-46 | nota con 3 righe, approvate 2 | `decide_expense_report` | 2 `approved`, 1 `rejected`, nota `approved` |
| TC-47 | rifiuto senza motivo | `decide_expense_report(false)` | `REASON_REQUIRED` |
| TC-48 | admin | legge note, righe e scontrini in bozza; poi l'operatore invia | non li vede; dopo l'invio sì (D-68) |
| TC-49 | utente disattivato | qualsiasi RPC | `NOT_AUTHENTICATED` |
| TC-50 | job alle 23:31 di giovedì, s3 fine presunta 19:30 | `job_overtime()` | `overtime_reminder` a Giulia e a chi è in servizio, una sola volta |
| TC-51 | operatore Luca | `update profiles set works_shifts = false` / `is_k9 = true` su sé stesso | rifiutato da `guard_profile_update` |
| TC-52 | operatore | `update profiles set system_role` / `active` su sé stesso | rifiutato; `phone` e `locale` passano |
| TC-53 | utente disattivato con JWT ancora valido | `select` su `shifts`, `time_entries` | nessuna riga |
| TC-54 | admin con sessione `aal1` | `save_shift`, `decide_leave` | `FORBIDDEN` |
| TC-55 | ruolo `anon` | qualsiasi RPC | permesso negato (nessun `execute`) |
| TC-56 | Luca | `insert` in `chat_messages` con `author_id` di Giulia | rifiutato |
| TC-57 | Davide, non assegnato a VIP-B | `select` su `projects` | non vede VIP-B |
| TC-58 | Davide | `select` su `audit_log`; `shift_history(s3)` | nessuna riga; testi senza `before`/`after` |
| TC-59 | operatore con scontrino di una spesa inviata | upload sullo stesso percorso / delete del file | rifiutati dalle policy del bucket |
| TC-90 | Marco offline: entrata, pausa, fine pausa in coda | invio delle 3 azioni con `p_shift_id` | timbratura e pausa corrette, nessun riferimento mancante |
| TC-91 | stessa `end_break` inviata due volte | seconda chiamata | stessa risposta della prima, nessun errore |
| TC-92 | `p_offline = false`, `device_at` 1 ora prima | `punch_in` | entrata all'ora del server, non a `device_at` |
| TC-93 | Marco con fine richiesta alle 11:50 | Giulia `close_service` alle 19:30 con Marco selezionato | `clock_out_at` di Marco = 11:50 |
| TC-94 | Giulia chiude per tutti tranne Luca | poi un admin `confirm_end` di Luca | servizio `closed` in automatico (R-32b) |
| TC-95 | Giulia TL fuori zona | Giulia `resolve_out_of_zone` sulla propria | `FORBIDDEN`; un admin può |
| TC-96 | Sara admin con la nota di ottobre inviata, Massimiliano admin attivo | Sara `decide_expense_report` sulla propria | `SELF_DECISION` |
| TC-97 | adesso = gio 26 | Luca `send_expense_report` della nota di novembre | `REPORT_TOO_EARLY`; con adesso = lun 30 passa |
| TC-98 | due admin aprono s4 | il secondo salva con `updated_at` vecchio | `STALE` |
| TC-99 | Luca ha timbrato su s3 | `save_shift` che toglie Luca da s3 | `ASSIGNMENT_HAS_ENTRY` |
| TC-100 | Davide con Zeus su s5, cambio in attesa verso Marco | `save_shift` sposta s5 di un'ora | cambio `cancelled`, notifiche `swap_cancelled` |
| TC-101 | cambio turno accettato da Marco | Marco legge il canale VIP-A · Team | lo legge (membership calcolata) |
| TC-102 | Marco ha già una timbratura aperta su s3 | `punch_in` su un altro turno | `INVALID_STATE` |
| TC-103 | stesso token push registrato da Luca dopo Davide | `register_push_token` | il token passa a Luca, Davide non riceve più |
| TC-104 | richiesta di fine di Marco in attesa da 31 min | `job_end_request_reminder()` | nuova `end_requested` a Giulia e agli admin; nessuna dopo altri 10 min |
| TC-105 | Max è personale di Marco | `insert` in `dog_handlers` di Max con Davide | rifiutato (D-07) |
| TC-106 | nota di ottobre di Giulia approvata con Pasti spuntata e Taxi no | `archive-expense-report` | PDF in `archives` con la pagina di riepilogo (Taxi segnata "Rifiutata" e fuori dai totali) + 2 pagine scontrino; `archive_path = '2026-10/{id di Giulia}.pdf'`, `archive_status = 'ready'`. Le foto nel PDF sono gli stessi byte JPEG salvati in `receipts` |
| TC-107 | PDF non ancora scaricato | `purge-receipts` del mese | nessun file cancellato, errore `INVALID_STATE` |
| TC-107b | PDF scaricato, `archive_backed_up_at` vuoto | `purge-receipts` del mese | nessun file cancellato, errore `INVALID_STATE` |
| TC-108 | PDF scaricato e con backup, nota `sent` di un altro | `purge-receipts` | cancellate solo le foto delle note `approved`, registro `expense.archive_purged` |
| TC-109 | `storage_usage` da 3 mesi, 700 MB (68%), crescita 200 MB/mese | `storage_status()` | `warn = true` per l'autonomia: (1024 − 700) / 200 = 1,6 mesi |
| TC-109b | `storage_usage` da 3 mesi, 850 MB (83%), crescita 10 MB/mese | `storage_status()` | `warn = true` per la regola dell'80% |
| TC-109c | solo 10 giorni di misure, 400 MB, crescita apparente 300 MB/mese | `storage_status()` | `warn = false`: sotto i 30 giorni vale solo l'80% |
| TC-110 | Giulia chiude per tutti tranne Luca (servizio ancora `open`) | Giulia `save_service_report` | salvato, `report_owner_id` = Giulia; dopo il `confirm_end` di Luca da un admin il servizio è `closed` e `report_owner_id` resta Giulia |
| TC-111 | ferie di Luca 3-4/12 approvate | admin `revoke_leave` senza motivo / con motivo | `REASON_REQUIRED` / `cancelled`, notifica `leave_revoked`, registro `leave.revoked`. Sulle ferie di Davide del 25/11 (già finite): `INVALID_STATE` |
| TC-112 | Giulia TL, Marco con richiesta di fine in attesa | `transfer_team_leader` a Marco | `INVALID_STATE` |
| TC-113 | admin | cambia `settings.retention_months` | riga `master.updated` in `audit_log` con `entity_id = 'retention_months'` (chiave testuale) |
| TC-114 | mese di 19 mesi fa chiuso ma non esportato | `job_retention()` | nessuna timbratura cancellata, notifica `retention_blocked`; dopo `export-hours` del mese il job cancella e scrive `retention.purged` |
| TC-115 | Sara unica admin attiva | `set-user-active` su Sara stessa; `update profiles set system_role = 'operator'` su di lei | `LAST_ADMIN` in entrambi i casi |
| TC-116 | adesso = ven 27 07:00, Luca offline preme Inizia turno su s4, poi un admin lo toglie da s4 | arriva `punch_in` con `p_offline = true` | risposta `{ ok: false, error }`, riga in `client_ops`, registro `punch.rejected`, notifica `punch_rejected` a Giulia e agli admin; la stessa chiamata ripetuta dà la stessa risposta |
| TC-117 | SOS di Luca su s3 | Giulia `resolve_sos` con il motivo, poi un admin `resolve_sos` | primo: chiuso, `sos_resolved` a Luca e agli admin; secondo: `INVALID_STATE` (D-69 S-6) |
| TC-118 | Davide | `profile_directory()` | tutti i profili, anche Sara con cui non ha turni; nessun telefono né email |
| TC-119 | adesso = sab 28 10:00, nessuna entrata su s4 | `hours_report` con `never_opened` | s4 per Giulia, Marco e Luca con `flags = ['never_opened']` |
| TC-120 | ultimo backup riuscito in `job_runs` 40 ore fa | `job_backup_check()` alle 10 | `backup_missing` agli admin, una volta sola quel giorno |
| TC-121 | una notifica di 91 giorni fa e una di 89 | `job_cleanup_ops()` | cancellata solo la prima |
| TC-122 | file dello scontrino non caricato | `add_expense` | `RECEIPT_REQUIRED` |
| TC-123 | s3 già iniziato | Marco `request_swap` su s3 | `SHIFT_STARTED` |

## End-to-end mobile (Maestro, `apps/mobile/e2e`)

| ID | Flusso |
|---|---|
| TC-60 | Login come Marco (timbratura aperta su s3) → l'app apre Timbra |
| TC-61 | Timbra in zona → timer parte → Pausa → Riprendi → Fine turno → "Fine turno richiesta" |
| TC-62 | Modalità aereo → Inizia turno → "In coda: 1" → rete → coda vuota, timbratura sul server |
| TC-62b | Coda con 2 azioni → Esci → foglio "Hai 2 azioni non ancora inviate" → Resta |
| TC-63 | Posizione finta lontana → foglio fuori zona → Timbra comunque → riquadro ambra |
| TC-64 | Giulia: Servizio → Era sul punto → card sparisce, badge diminuisce |
| TC-65 | Giulia: Termina servizio → Chiudi per tutti → togli Luca → Chiudi turno per 2 → report → note → Salva |
| TC-66 | Nuova spesa senza foto → pulsante disabilitato; con foto → riga nella nota |
| TC-67 | Ultimo giorno del mese: Invia nota → righe non eliminabili. Prima: pulsante disabilitato con "Potrai inviarla dal 30 novembre" |
| TC-68 | Chiedi cambio K9 → candidati bloccati in rosso, idonei in verde |
| TC-69 | SOS rilasciato a 1 s → niente; tenuto 2 s → foglio "SOS inviato" |
| TC-70 | Admin sezione operatore (Altro → Sezione) → schede da operatore |
| TC-71 | Notifica `sos` toccata → M-22b con posizione e **Apri in Mappe** → **Chiudi l'SOS** con motivo e seconda conferma → card "Chiuso da {nome}" (D-69 S-6) |
| TC-72 | Giulia: Termina servizio → Passa il ruolo: chi ha chiesto di finire non compare nella select |

## End-to-end pannello (Playwright, `apps/admin/e2e`)

| ID | Flusso |
|---|---|
| TC-80 | Login operatore → messaggio "riservato agli admin" e logout |
| TC-81 | Calendario → Nuovo turno con Luca su un orario già occupato → avviso → Salva comunque → registro |
| TC-82 | Vista Settimana → clic su VIP-A giovedì → pannello con transizioni |
| TC-83 | Ore → filtro "Fuori zona da verificare" → Correggi senza motivo → errore; con motivo → chip "Corretta" |
| TC-84 | Chiudi novembre → Correggi sparisce → Riapri con motivo |
| TC-85 | Note spese → Apri → togli una spunta → Approva → totali aggiornati |
| TC-86 | Report → clic su operatore → scheda → "‹ Report" torna al Report |
| TC-87 | Cani → Zeus Infortunato → avviso su turni futuri → nel calendario "!" |
| TC-88 | Export Excel ore → file con una riga per operatore × progetto |
| TC-89 | Ferie → Approvate → **Annulla** sulle ferie di Luca → motivo → stato "Annullata" con il motivo |
| TC-89b | Note spese → Archivio → **Scarica tutti i PDF (ZIP)** → ZIP con un PDF per nota; **Libera lo spazio** disattivato con "In attesa del backup di stanotte" finché manca `archive_backed_up_at` |
| TC-89c | `/operatori/scheda?id={id di Luca}` aperto direttamente → scheda di Luca (export statico) |

## Prima del rilascio (manuale)
- PWA su iPhone (iOS 16.4+): installazione dalla schermata Home, permesso notifiche, arrivo di `sos`, `end_confirmed` e `service_opened` con l'app chiusa; Timbra offline e sincronizzazione alla riapertura; foto scontrino dalla fotocamera.
- iPhone SE, iPhone con notch, iPhone con Dynamic Island, Android con foro e con tasti: nessun contenuto sotto notch, isola o barre.
- Tema scuro su tutte le schermate.
- Testo di sistema al massimo: nessun testo tagliato su Timbra, Servizio, Nuova spesa.
- VoiceOver e TalkBack: Timbra completa usabile.
- Pannello su Chrome, Edge, Safari a 1280 e 1920 px, sull'indirizzo `workers.dev` di staging (non solo in locale).
- Invito email e reset password: arrivano a una casella Gmail e a una Outlook, non nello spam, dall'SMTP di Aruba (D-27); il link apre il pannello o la PWA dell'ambiente giusto (Redirect URLs di Supabase).
- Gli operatori installano la PWA solo dall'indirizzo di produzione `ephorax-app.<account>.workers.dev` (D-24), mai da quello di staging, con il sottodominio scelto in T-07.
- PWA: una notifica toccata con l'app chiusa apre la schermata giusta (`/turni/{id}`, `/sos/{id}`); un indirizzo interno aperto direttamente non dà 404.
- APK: push Android ricevute con l'app chiusa (FCM configurato su EAS).
- Pannello e PWA: intestazioni di `15` presenti (`curl -I`) e nessun errore CSP nella console; mappa di A-13 visibile.
- Backup: un ripristino completo di prova (database + file da R2) su un progetto vuoto riuscito, con la chiave `age` presa dalla copia stampata.
- APK: installazione su un Android pulito da link, con "origini sconosciute"; l'app chiede l'aggiornamento se sotto `min_android_version`.

## Casi aggiunti durante lo sviluppo

Casi scritti nella Parte B per coprire ciò che i documenti chiedono e i casi sopra non verificano. Fonte e file in `sviluppo/TEST.md`.

### T-01

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-200 | monorepo di T-01 | `pnpm lint && pnpm typecheck` | uscita 0, nessun errore |
| TC-201 | `apps/admin` con `output: 'export'` | `pnpm --filter admin build` | `apps/admin/out/index.html` esiste |
| TC-202 | `apps/mobile` Expo | `pnpm --filter mobile web:build` | `apps/mobile/dist/index.html` esiste |
| TC-254 | file di prova con `dangerouslySetInnerHTML` e `color: '#ff0000'` in un componente | ESLint con la config condivisa | due errori |
| TC-425 | dipendenze installate | `pnpm audit --audit-level high` | uscita 0 |

### T-02

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-203 | migrazioni applicate | si interroga il catalogo | le 26 tabelle di 04 esistono con le colonne indicate |
| TC-204 | migrazioni applicate | si leggono gli enum | ogni enum ha esattamente i valori di 04 (niente `planner`) |
| TC-205 | migrazioni applicate, senza seed | si leggono le tabelle di catalogo | 4 certificazioni, 4 tipi di progetto, 3 requisiti, tutte le chiavi di `settings` con i loro valori, canali Annunci (`read_only`) e Canale K9 |
| TC-206 | `app.now` impostato | si chiama `app_now()` con `app.test_mode` off e on | off: ora reale; on: `app.now`; `authenticated` non ha `execute` su `app_now` |
| TC-207 | DB locale con le migrazioni | `pnpm db:types` | `packages/shared/src/db.types.ts` contiene tutte le tabelle di 04 |
| TC-208 | Luca | insert porto d'armi senza data; K9 con data | entrambi rifiutati; porto d'armi con data e K9 senza data accettati |
| TC-209 | Marco K9 con Max personale | delete della certificazione k9 di Marco; poi insert k9 a Luca | Marco `is_k9 = false`, Max `pool` senza proprietario; Luca `is_k9 = true` |
| TC-210 | timbratura di Marco su s3 | insert di una pausa con solo `time_entry_id` | `shift_id` = s3, `profile_id` = Marco |
| TC-211 | Zeus del pool con conduttori Davide e Marco | Zeus diventa personale di Davide | binomio di Marco chiuso (`valid_to`), resta solo Davide |
| TC-212 | seed | insert che violano ciascun vincolo | rifiutati: operator_works, one_personal_dog_per_owner, one_primary_handler, one_tl_per_shift, override_all_or_none, override_radius, receipt_path_owner, FK composta delle spese, swap_different, one_pending_swap, one_open_break, one_open_entry_per_person, una timbratura per turno, importo fuori 1…500000 |
| TC-213 | s4 | update di s4 e di un profilo | `updated_at` cambiato |
| TC-214 | migrazioni applicate | si legge `pg_extension` | le tre estensioni sono installate |

### T-03

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-215 | migrazioni applicate | per ogni tabella di `public` | `relrowsecurity = true` |
| TC-216 | migrazioni applicate | per ogni funzione di `public` | `anon` non ha `execute`; `fn_conflicts`, `fn_work_minutes`, `app_now`, `job_*` e funzioni di trigger non hanno `execute` per `authenticated` |
| TC-217 | migrazioni applicate | per ogni vista di `public` | opzione `security_invoker = true` |
| TC-218 | seed | si chiamano `auth_role`, `is_active_user`, `is_mfa`, `is_admin`, `is_tl_of`, `is_on_shift`, `shares_shift_with`, `can_see_shift`, `is_channel_member` con utenti diversi | NULL per disattivati; `is_admin` solo con aal2; `can_see_shift` vero per il destinatario di un cambio pending; Annunci a tutti, Canale K9 solo K9 e admin, canale di progetto entro 30 giorni dall'ultimo turno |
| TC-219 | Luca (turni con Giulia, Marco, Davide) | `select` su `profiles` | vede sé, Giulia, Marco, Davide; non Sara né Massimiliano; admin aal2 vede tutti |
| TC-220 | Luca, anon | `select` su `operator_certifications`, `certification_types`, `project_types`, `project_type_requirements` | Luca vede solo le sue certificazioni e tutti i cataloghi; anon nessuna riga |
| TC-221 | Luca | `select` su `dogs`, `dog_handlers` | vede Max e Zeus (sui suoi turni), non Ila, Bruno, Tess |
| TC-222 | s4 rimosso (soft delete); cambio pending di s5 da Davide a Marco | Luca e Marco leggono `shifts` e `shift_assignments` | Luca non vede s4 rimosso né s5; Marco vede s5 |
| TC-223 | pause di s6 e s1 | Luca, Giulia, Davide leggono `breaks` | Luca la sua di s6; Giulia tutte di s6 e s1; Davide nessuna |
| TC-224 | ferie di Davide, Luca, Sara; cambio Davide → Marco | Luca legge `leave_requests`, Marco legge `shift_swaps` | Luca solo la sua ferie; Marco vede il cambio di cui è destinatario; Luca no |
| TC-225 | spesa di Davide collegata a s9 (TL Davide), spese di Giulia e Sara | Luca, Davide leggono `expenses` | Luca solo le sue; Davide le sue (s9); nessuno quelle di Sara |
| TC-226 | Luca, Massimiliano aal2 | select e insert in `chat_channels`, `chat_members`, `chat_messages` | Luca non vede il Canale K9; non scrive in Annunci; admin sì; nessuno modifica o cancella un messaggio; `chat_members` solo le proprie righe |
| TC-227 | notifiche e token di due persone | `select` dei due | ognuno solo i suoi; `client_ops` nessuna riga, anche per admin |
| TC-228 | SOS di Luca su s3 | Giulia, Luca, Davide, Massimiliano aal2 leggono `sos_events` | Giulia, Luca, Massimiliano sì; Davide no |
| TC-229 | righe nel registro | operatore e admin aal2 leggono; admin aal2 prova update, delete, truncate di `audit_log` | operatore nessuna riga; admin legge; update, delete e truncate rifiutati |
| TC-230 | Luca, Massimiliano aal2 | select e update di `settings` | entrambi leggono; solo l'admin aggiorna |
| TC-231 | Luca e Massimiliano aal2 | insert, update, delete diretti su `time_entries`, `breaks`, `shifts`, `shift_assignments`, `leave_requests`, `shift_swaps`, `expense_reports`, `expenses`, `sos_events`, `notifications`, `month_closures` | tutti rifiutati, anche per l'admin |
| TC-232 | Massimiliano aal2, Massimiliano aal1, Luca | insert/update su `profiles`, `operator_certifications`, `dogs`, `dog_handlers`, `projects`, `project_types`, `certification_types` | aal2 riesce; aal1 e Luca rifiutati |
| TC-233 | Luca | upload su `{uid}/2026-11/{uuid}.jpg` JPEG; su percorso di Marco; nome non uuid; PNG; 3 MB | solo il primo accettato; bucket privato |
| TC-234 | scontrino di Luca collegato a una spesa e uno orfano | Luca, Marco, admin aal2 leggono; Luca cancella | Luca e admin leggono, Marco no; Luca cancella solo l'orfano |
| TC-235 | un PDF in `archives` | Luca e admin aal2 leggono; Luca e admin scrivono e cancellano | solo l'admin legge; nessun utente scrive o cancella |
| TC-236 | utente in `auth.users` senza riga in `profiles` | chiama una RPC | `NOT_AUTHENTICATED`; `select` senza righe |
| TC-424 | `supabase/config.jsonc` | si legge la config | `minimum_password_length = 10`, MFA TOTP abilitata in iscrizione e verifica |
| TC-436 | seed; Marco con il nome in codice Falco | si leggono i profili; Luca prende lo stesso nome in codice; cambiano nome e cognome; Luca chiama profile_directory | "Bianchi G.", nome e cognome divisi all'ultimo spazio, "Massimiliano" senza nome; "Falco" al posto di "Polo M."; `ALIAS_TAKEN`; "De Luca A."; agli altri mai il nome completo (D-64.2) |

### T-04

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-237 | `pnpm db:reset` | si contano le righe | 6 profili (2 admin), 5 cani (1 personale), 5 progetti con 5 canali di progetto, 8 turni, 11 timbrature (3 aperte su s3), 4 pause, 3 ferie, 6 spese, 5 note spese, 4 messaggi |
| TC-238 | seed | si leggono note e spese | note di ottobre di Sara (inviata 31/10 18:10) e Giulia (18:40) `sent`; Carburante Sara 6240 del 30/10 su Evento Milano; Pasti Giulia 3800 del 30/10 VIP-A anticipata per il VIP senza turno; Taxi Giulia 2400 del 29/10; note di novembre `draft` solo per Luca, Marco, Davide; Taxi di Davide 1850 collegata a s9 |
| TC-239 | seed | si leggono turni e timbrature | s5 ven 27 18:00 → sab 28 02:00; s3 aperto (`is_open_ended`) e `open`; TL e cani come nel mockup; Luca fuori zona su s3; orari in UTC che mostrati in Europe/Rome coincidono col mockup |
| TC-240 | `seed.sql` e `SEED_PASSWORD` | `pnpm db:seed-passwords`, poi login dei 6 utenti | `seed.sql` non contiene password né hash utilizzabili; dopo lo script tutti entrano |

### T-05

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-241 | pause 13:00–13:30 chiusa e 15:00 aperta, now 15:10 | `breakMinutes` | 40 |
| TC-242 | due punti a distanza nota | `haversine` | metri interi entro l'1% del valore atteso |
| TC-243 | posizione null; posizione sul punto con `mocked` | `inZone` | fuori zona in entrambi i casi |
| TC-244 | Davide ferie approvate 25/11 | nuovo turno di Davide mer 25 | `leave` "Ferie approvate 25/11" |
| TC-245 | operatore senza porto d'armi | turno escort | `cert_missing` "Manca: Porto d'armi" |
| TC-246 | Luca porto d'armi scaduto prima del turno | turno escort dopo la scadenza | `cert_expired`, contato |
| TC-247 | Luca con Zeus; Zeus infortunato; Zeus già su s5 | `conflicts` | i tre avvisi con i testi di R-11 |
| TC-248 | turno rimosso sovrapposto; modifica di un turno esistente | `conflicts` e conteggio | nessun avviso dal turno rimosso né da sé stesso; `count` esclude `cert_expiring` |
| TC-249 | un avviso per codice | testo renderizzato | uguale alla colonna "Testo (it)" di R-11 con i segnaposto sostituiti |
| TC-250 | istanti UTC, anche a cavallo del cambio d'ora del 25/10/2026 | formattatori | "ven 27 nov", `HH:mm` locali; il giorno di un turno oltre la mezzanotte è quello di inizio |
| TC-251 | `packages/shared/i18n/it.json` | si confronta con 07 e 11 | ogni codice di errore ha `errors.<CODICE>` col testo di 07; ogni `kind` ha `notifications.<kind>.title` e `.body`; `en.json` non esiste |
| TC-252 | `packages/tokens` | si leggono i token e `tokens.css` | colori chiaro e scuro, colori progetto, tipografia, spazi e raggi uguali a 10; `tokens.css` con le stesse variabili |
| TC-253 | elenco delle RPC di 07 | si leggono `packages/shared/src/schemas` | uno schema per RPC, chiavi = nomi dei parametri `p_*` |

### T-06

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-255 | Luca, nessuna timbratura aperta e non TL del turno corrente | login | barra Turni · Timbra · Spese · Chat · Altro, si apre Turni |
| TC-256 | Giulia TL di s3 aperto | login | Turni · Servizio · Timbra · Chat · Altro; si apre Timbra (timbratura aperta, R-27) |
| TC-257 | Massimiliano con TOTP del seed | login; senza codice; poi con codice | senza codice schede da operatore; con codice Pianifica · Approva · Ore · Chat · Altro; Altro mostra Sezione; admin senza `works_shifts` senza codice vede solo Esci |
| TC-258 | email del seed, password sbagliata | Accedi | "Email o password non corretti." |
| TC-259 | PWA aperta in Safari non dalla Home; poi con user agent Android | apertura | "Installa Ephorax" con i passi e "Continua nel browser"; su Android **Scarica per Android** |
| TC-260 | export web | si leggono `dist/` | `manifest.webmanifest` con nome, icone, `display: standalone`; service worker con versione, `push` con `showNotification`, `notificationclick` con focus/openWindow; `web.output: single` |
| TC-261 | sessione valida, ultima apertura salvata 31 giorni fa | apertura della PWA | logout e M-01 con "Per sicurezza, dopo 30 giorni senza aprire l'app devi accedere di nuovo." |
| TC-263 | `prefers-color-scheme: dark` | apertura di Turni | sfondo `#000000`, testo `#F5F5F7` |
| TC-426 | `Platform.OS` android / web | si crea il client Supabase | su Android lo storage è `expo-secure-store`, sul web lo storage del browser; mai AsyncStorage per il token |

### T-07

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-265 | Massimiliano con TOTP | login + codice | barra laterale con Calendario, Operatori, Cani e binomi, Ferie, Ore, Note spese, Report, Registro, Impostazioni, nome e ruolo, Esci |
| TC-266 | admin senza fattori MFA | login | QR code e campo codice; con codice giusto la sessione è aal2 |
| TC-267 | admin con sessione aal1 | apre il pannello | il pannello chiede il codice prima di procedere |
| TC-268 | `apps/admin` | si legge `next.config` e il sorgente | `output: 'export'`, `images.unoptimized: true`; nessun `middleware`, route handler, server action, `[param]` |
| TC-269 | `wrangler.jsonc` di pannello e PWA | si leggono | nomi `ephorax-admin`, `ephorax-app`, env `staging` con `-staging`, `"workers_dev": true`, solo `assets`; PWA con `not_found_handling = single-page-application` |
| TC-270 | `public/_headers` del pannello e della PWA | si leggono | HSTS, `nosniff`, `Referrer-Policy: strict-origin`, CSP con self e Supabase (https e wss), `img-src` con `blob:` `data:`; pannello anche `X-Frame-Options: DENY`, tile OSM e `script-src 'self' 'unsafe-inline'`; PWA `script-src 'self'` |
| TC-271 | `pnpm --filter admin preview` | apertura delle pagine principali | le intestazioni di 15 sono nella risposta; nessun errore CSP in console |
| TC-272 | `apps/admin/out` e `apps/mobile/dist` | si cercano i segreti | nessuna service role, `VAPID_PRIVATE_KEY`, `PUSH_WEBHOOK_SECRET`, token Cloudflare/Expo, JWT con `role: service_role` |
| TC-273 | pannello pubblicato in staging | login admin | vede tutte le voci; intestazioni presenti |
| TC-274 | finestra 900 px | apertura | barra laterale nascosta, icona menu in alto a sinistra la apre |

### T-08

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-275 | chiavi VAPID di prova, servizio push finto | invio di una push | richiesta firmata VAPID e payload cifrato accettati dal servizio finto |
| TC-276 | 30 JPEG 1600 px qualità 0.7 | generazione del PDF | CPU misurata < 1 s; memoria e dimensione registrate; i JPEG nel PDF sono gli stessi byte |
| TC-279 | pannello di prova su `workers.dev` | richiesta HEAD e apertura | intestazioni di 15; console senza errori CSP |
| TC-281 | progetto di staging con dati di prova | job di backup, poi ripristino | tre file del DB e file su R2 cifrati; ripristino con gli stessi conteggi e gli stessi file |
| TC-437 | scripts/restore-local | si leggono installa.ps1 e ripristino-mensile.ps1 | chiave age e token salvati solo con DPAPI; attività mensile con l'utente collegato; backup mensile da R2 decifrato e ripristinato con restore-check.sh; niente in chiaro dopo la prova; report con l'esito; nessun segreto negli script (D-70) |

### T-10

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-282 | admin aal2, admin aal1, operatore, nessun JWT | POST con nome, email, ruolo, K9; poi `resend: true` | aal2: utente Auth, profilo con email, certificazione k9, `user.created`, email nella casella di prova locale; profilo fallito → utente Auth cancellato; resend reinvia; aal1/operatore `FORBIDDEN`; senza JWT 401 |
| TC-283 | Luca con token push e sessione | admin disattiva e riattiva Luca; admin su sé stesso; operatore su Luca | disattivato: `active = false`, sessioni revocate, token cancellati, `user.deactivated`; riattivato: `user.reactivated`; su sé `LAST_ADMIN`; operatore `FORBIDDEN` |
| TC-284 | Sara admin con fattore TOTP | Massimiliano azzera Sara; Massimiliano su sé; operatore su Sara | fattori di Sara cancellati, sessioni revocate, `user.mfa_reset`; su sé `FORBIDDEN`; operatore `FORBIDDEN` |
| TC-285 | admin aal2 | update di profilo, certificazione, cane, binomio, progetto, tipo, requisito, certificazione di catalogo | una riga `master.updated` per modifica, con attore e before/after dei soli campi cambiati |
| TC-286 | due admin attivi | Massimiliano cambia ruolo a Luca; toglie `active` o admin a sé stesso; ultimo admin reso operatore | il primo riesce; su sé stesso `LAST_ADMIN` anche con un altro admin; nessun cambio lascia zero admin attivi |
| TC-287 | admin | Nuovo operatore; modifica telefono; certificazione con scadenza; disattiva chi ha turni futuri | operatore in tabella; "Salvato"; avviso "Ha {n} turni in programma…"; chip certificazioni verde/grigio/ambra/rosso |
| TC-288 | scadenze nulla, +60, +30, +4, −1 giorni | `certStatus` | nessuna scadenza, valida, in scadenza (≤ 30 g), in scadenza, scaduta |
| TC-289 | Massimiliano | reinvia invito; Azzera verifica su Sara; apre la propria scheda | invito reinviato; conferma "Al prossimo accesso Sara Marini dovrà configurare…"; sulla propria Attivo e Ruolo non modificabili, Azzera non presente |
| TC-290 | Massimiliano sezione admin | Altro → Operatori → scheda di Luca; cambia telefono | elenco con chip; toast "Salvato"; sulla propria scheda Attivo bloccato |
| TC-422 | Luca (porto d'armi in scadenza), Marco (K9 con Max) | Altro → Certificazioni | Luca: "In scadenza"; Marco: K9 "Nessuna scadenza" e "Il mio cane: Max · Antidroga · Patrol · Protezione · Operativo" |

### T-11

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-291 | Zeus su s5 futuro | admin `set_dog_status(Zeus, injured)`; operatore lo stesso | `affected_shift_ids` contiene s5, `dog.status` nel registro, avviso `dog_unavailable` su s5; operatore `FORBIDDEN` |
| TC-292 | admin | nuovo cane personale per Marco; togliere K9 a Marco | secondo personale rifiutato; conferma "Max diventerà un cane del pool. Continuare?"; Max chip Pool |

### T-12

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-293 | admin aal2 | insert di VIP-C | canale `project` "VIP-C · Team" |
| TC-294 | admin | modale progetto: clic sulla mappa, cursore raggio, coordinate a mano | punto e cerchio del raggio, attribuzione "© OpenStreetMap"; nessuna richiesta di rete oltre Supabase e `tile.openstreetmap.org` |
| TC-295 | admin | modifica requisiti di un tipo; nuova certificazione; parametro riposo minimo | salvati; `label_en` = `label_it`; registro `settings.updated` "Parametro rest_min_minutes: 660 → 600" |
| TC-428 | A-13 Parametri | si sceglie Mercoledì nel giorno del riepilogo | default Lunedì; "Salvato"; `cert_summary_weekday` = 3 (D-59) |

### T-13

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-296 | 10 bozze di turno in una fixture condivisa | `check_conflicts` e `conflicts()` | stessi codici, livelli, persone e testi |
| TC-297 | bozza con cert_expiring e overlap; turno K9 senza cani | `check_conflicts` da admin; da operatore | `count` esclude le info; `k9_without_dog` con `profile_id` null; operatore `FORBIDDEN` |
| TC-298 | admin aal2 | nessun operatore; profilo disattivato; profilo senza `works_shifts`; cane non attivo; progetto non attivo | `VALIDATION` per ciascuno |
| TC-299 | turno nuovo senza TL; s3 aperto | `save_shift`; poi cambio TL di s3 da Giulia a Marco | il primo dell'elenco diventa TL; su s3 Marco TL, notifica `tl_transferred`, registro `shift.tl_changed` |
| TC-300 | progetto Training K9; turno aperto | `save_shift` | `kind = training`; `is_open_ended` salvato con la fine presunta |
| TC-301 | s3 con timbrature, s4 senza, ottobre chiuso con un turno | `delete_shift` s3, s4; cambio progetto di s3; modifica e rimozione del turno di ottobre; operatore `delete_shift` | s3 `SHIFT_HAS_ENTRIES`; s4 `deleted_at`, notifica `shift_deleted`, cambi pending `cancelled`, registro `shift.deleted`; cambio progetto `VALIDATION`; ottobre `MONTH_CLOSED`; operatore `FORBIDDEN` |
| TC-302 | admin crea un turno con Luca e Marco, poi sposta l'orario e sostituisce Marco con Davide | `save_shift` | creazione: `shift_assigned` a Luca e Marco, `shift.created`; modifica: `shift_changed` a Luca, Marco, Davide, `shift.updated`; niente all'admin autore |
| TC-303 | turno K9, si aggiunge Marco | `defaultDogFor` | Max selezionato; senza `requires_k9` nessun cane |

### T-14

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-304 | seed | Calendario, Per operatore | righe con "K9" e "admin"; blocchetti `07:30-19:30 VIP-A · Max`; ferie di Davide rosso chiaro; Training tratteggiato; clic su cella vuota → editor con operatore e giorno |
| TC-305 | seed, adesso gio 26 07:40 | Settimana | s5 con "→" venerdì e "↳" sabato; giovedì in cerchio rosso, linea sull'ora; scorrimento sulle 05:00; clic vuoto → editor con quell'ora e 8 h |
| TC-306 | tre eventi di cui due sovrapposti | `layoutDay` | due corsie per i sovrapposti, larghezza piena per l'altro, come nel mockup |
| TC-307 | due schede sullo stesso turno | salva con avvisi; salva nella seconda scheda; tasti N, ←, →, T, Esc | modale "Salvare con {n} avvisi?…"; "Il turno è stato modificato da {nome}…" con **Ricarica**; scorciatoie funzionano |

### T-15

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-308 | Massimiliano sezione admin | Pianifica → Nuovo turno con Luca sovrapposto | riepilogo ambra "1 avvisi…", **Salva comunque (1)**, turno nella striscia del giorno con chip "1 avvisi" |
| TC-309 | Luca | I miei turni → s4 | card con orari, TL, colleghi, chip; scheda con blocchi Cosa succede, Dove (schema del raggio, Apri in Mappe), Il team, Requisiti ("Per te: Porto d'armi scade il…"), Note, Cronologia |
| TC-310 | s3 aperto | scheda s3 come Massimiliano admin, Giulia TL, Luca | admin "Gestione del turno…"; Giulia "Gestione del servizio…"; Luca "Solo gli admin e il team leader…"; Chiedi cambio turno solo su turni non iniziati |
| TC-311 | coordinate del luogo | `mapsUrl` su web/iOS e Android | Apple Mappe sulla PWA iPhone, Google Maps su Android, con le coordinate |

### T-16

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-312 | adesso gio 26 07:40; Marco aperto su s3; adesso gio 27 03:00 (oltre la finestra di s3) | Luca `punch_in` su s4; si chiede il turno corrente di Marco | `NO_CURRENT_SHIFT`; per Marco resta s3 anche oltre la finestra |
| TC-313 | Davide ha timbrato e chiuso su s9 | `punch_in` su s9 | `ALREADY_CLOCKED_IN` |
| TC-314 | Davide non assegnato a s4; s4 rimosso; novembre chiuso | `punch_in` | `FORBIDDEN`; `NOT_FOUND`; `MONTH_CLOSED` (online) |
| TC-315 | s4 con override del luogo | `punch_in` sul punto dell'override; senza posizione; con `p_mocked` | in zona con l'override; null → fuori zona distanza null; simulata → `mock_location`, fuori zona |
| TC-316 | Giulia TL di s4, a 480 m | `punch_in` confermato | `out_of_zone` a Sara e Massimiliano, non a Giulia |
| TC-317 | Marco su s3 | due `start_break`; `end_break` senza pausa; `start_break` con fine richiesta; Davide `start_break` su s4 | secondo `INVALID_STATE`; `INVALID_STATE`; `INVALID_STATE`; `FORBIDDEN` |
| TC-318 | `device_at` dopo `device_now`; `device_at` 60 s prima | `punch_in` online | `FUTURE_TIME`; entrata a `device_at` corretto dello scarto |
| TC-319 | s6 `closed` | `punch_in` su s6 entro la finestra | `INVALID_STATE` |
| TC-320 | Giulia apre s4 | `punch_in` | `punch.in` e `service.opened` nel registro; nessuna coordinata in `before`/`after` |
| TC-321 | adesso ven 27 07:00, Luca su s4, Giulia non ancora entrata | Timbra; poi Giulia apre il servizio in un altro contesto; poi offline | chip zona; card ambra "Servizio non ancora aperto…" con la riga del TL senza rete; si sblocca da sola; offline "Sei offline: potrai timbrare lo stesso." |
| TC-322 | ultima posizione di 10 s e di 20 s fa; permesso negato | Inizia turno | riusa quella di 10 s; altrimenti `getCurrentPositionAsync` con timeout 8 s; negato → null e testo "Posizione non disponibile…" |

### T-17

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-323 | azione di 25 h fa; `end_break` prima di `start_break`; entrata offline prima che il TL apra | invio con `p_offline = true` | accettata con `clock_skew_flag` e notifica admin; `{ ok: false, error: INVALID_STATE }`; servizio non aperto → `SERVICE_NOT_OPEN` sollevato (si ritenta); dopo l'apertura entrata = `service_opened_at`, `corrected`, registro |
| TC-324 | stesso `client_op_id` | seconda chiamata | stessa risposta, nessuna riga in più |
| TC-325 | tre azioni di Marco e una di Luca | sincronizzazione con la sessione di Marco | scritte in outbox anche online; inviate in ordine `created_at` una alla volta; solo quelle di Marco; con `p_device_now` e `p_shift_id` |
| TC-326 | risposte: ok, rete, 5xx, `NOT_AUTHENTICATED`, `SERVICE_NOT_OPEN` dentro e fuori finestra, `ok: false`, `P0001` | sincronizzazione | ok → riga cancellata; rete/5xx/token → ritenta 5 s, 15 s, 60 s; `SERVICE_NOT_OPEN` ritenta finché nella finestra; rifiuti → riga e successive dello stesso turno in `failed_ops`; `p_offline` vero dal secondo tentativo |
| TC-327 | cache del server + pausa in coda | stato di Timbra | "In pausa", timer fermo all'inizio della pausa |
| TC-328 | coda con righe di due profili, cache, foto | Esci comunque | coda, cache e foto cancellate; `unregister_push_token` chiamato prima |
| TC-329 | IndexedDB finto | stesse operazioni dello store SQLite | stessi risultati; `navigator.storage.persist()` chiesto al primo avvio |
| TC-330 | azione rifiutata dal server; coda piena offline; ricarica della pagina | Timbra | riquadro rosso "Una timbratura non è stata accettata…" con **Ho capito**; "In coda: {n}. Apri l'app quando torna la rete."; dopo la ricarica la coda c'è ancora |
| TC-331 | Android offline con 2 azioni in coda | kill dell'app, riapertura, rete | coda ancora con 2 azioni, poi inviate |

### T-18

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-332 | richiesta di Marco | Luca la annulla; Marco la annulla; Marco di nuovo | Luca `INVALID_STATE` (non è sua: nessuna richiesta); Marco `working`, registro `end.cancelled`; seconda `INVALID_STATE` |
| TC-333 | richiesta di Marco; Giulia con richiesta propria | Luca conferma; Giulia sulla propria; admin; senza richiesta | `FORBIDDEN`; `FORBIDDEN`; admin riesce con `end_confirmed`, registro `end.confirmed`; `INVALID_STATE` |
| TC-334 | Marco in pausa; poi TL non in servizio | `request_end` | pausa chiusa all'ora della richiesta; `end_requested` agli admin; registro `end.requested` |
| TC-335 | Marco chiede la fine; Giulia conferma in un altro contesto | Timbra di Marco | Pausa disabilitata, **Annulla richiesta**, "Fine turno richiesta alle {ora}…"; poi card verde "Turno concluso…" e **Report del turno** |
| TC-336 | richiesta di Marco | Giulia: Servizio → Non ancora | card "Marco Polo chiede di terminare" sparisce; Marco vede "Il team leader ti chiede di restare in servizio." |

### T-19

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-337 | s3 aperto | id di un altro turno; Giulia senza la propria; admin non TL; Luca | `VALIDATION`; la sua aggiunta; `closed_by = admin`; `FORBIDDEN`; registro `service.closed_for` |
| TC-338 | s3 con solo Giulia in servizio | `request_end` di Giulia | timbratura chiusa, servizio `closed`, `report_owner_id` = Giulia, `{ status: closed, service_closed: true }`, registro `service.closed` |
| TC-339 | s3 aperto | Luca trasferisce; Giulia a Davide (non in servizio) | `FORBIDDEN`; `INVALID_STATE`; con Marco: `tl_transferred` a Marco e admin, registro `tl.transferred` |
| TC-340 | Luca fuori zona su s3 con una pausa alle 07:50 | Era sul punto; arrivo il giorno prima; dopo la pausa; prima di `starts_at − 120`; su timbratura non fuori zona; Marco (non TL) | orario invariato con `confirmed_on_site`; `VALIDATION` per i tre vincoli; `INVALID_STATE`; `FORBIDDEN`; registro con vecchio e nuovo valore |
| TC-341 | Giulia autore del report di s3 | `save_service_report` da Marco, da Giulia con 2001 caratteri, da Giulia; `service_summary` da Luca, Giulia, admin; `my_shift_report` di Luca | `FORBIDDEN`; `VALIDATION`; salvato con `service.report_saved`; Luca `FORBIDDEN`; Giulia e admin con persone, totali e `expenses_cents`; Luca solo i suoi dati |
| TC-343 | Giulia su Servizio, Marco su Timbra in due contesti | Marco va in pausa e chiede la fine | Giulia vede "In pausa" e poi la card di richiesta senza ricaricare |
| TC-344 | s3 aperto, Luca fuori zona | Giulia: Servizio; Correggi arrivo con ora futura | `3/3` in servizio, "da gestire" ambra, lista TEAM con stati; card fuori zona; "L'arrivo non può essere nel futuro" |
| TC-345 | Giulia chiude per tutti | report | card Report del servizio (durata, persone, totali, spese, note) e Il mio report; **Salva e chiudi** → "Report del servizio salvato" |
| TC-346 | Giulia sola in servizio | Fine turno | "Chiudere il servizio?" "Sei rimasto solo in servizio…" → report del servizio |

### T-20

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-347 | Luca | al < dal; dal < oggi; sovrapposta alla sua in attesa; nota di 301 caratteri; valida; admin senza `works_shifts` | `VALIDATION` × 4; `pending`, `leave_requested` agli admin, `leave.requested`; `FORBIDDEN` |
| TC-348 | ferie in attesa di Luca e di Sara | Marco annulla quella di Luca; Luca la annulla; admin decide quella annullata; Sara decide la propria; Sara unica admin attiva decide la propria; Luca decide | `FORBIDDEN`; `cancelled` (riga presente); `INVALID_STATE`; `SELF_DECISION`; riesce con `self_decision` nel registro; `FORBIDDEN`; `leave_decided` all'interessato |
| TC-349 | ferie di Luca 3-4/12 approvate e turno di Luca il 3/12 | `check_conflicts`; poi `revoke_leave` | avviso `leave`; dopo la revoca sparisce, il turno resta |
| TC-350 | seed | Ferie: approva quella di Luca; Sara vede la propria | "Ha {n} turni in quei giorni"; stato Approvata; ferie nel calendario come blocchetto; sulla propria "Serve un altro admin" |
| TC-351 | Luca; Massimiliano admin | Chiedi ferie; Annulla; Approva da M-25 | richiesta in elenco con stato; approvate con "Per annullarle chiedi al coordinatore."; annullate con chip e motivo; card ferie in M-25 |

### T-21

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-352 | s4 futuro di Luca | Davide (non assegnato); Luca | `FORBIDDEN`; candidati attivi con `works_shifts`, non sul turno; avvisi ambra (overlap, rest, leave); certificazione mancante bloccata; niente telefono ed email |
| TC-353 | s4 futuro di Luca | Davide; Luca verso un non candidato; Luca verso Sara; di nuovo; Luca dopo aver timbrato | `FORBIDDEN`; `VALIDATION`; `pending`, `swap_requested`, `swap.requested`; `INVALID_STATE`; `INVALID_STATE` |
| TC-354 | cambio pending | altri rispondono; rifiuto; risposta su non pending; accetto quando il candidato ha perso la certificazione; accetto con chi chiede TL | `FORBIDDEN`; `declined` + `swap_declined`; `INVALID_STATE`; `blocked` con motivi + `swap_blocked`, nessun cambio; il flag TL passa |
| TC-355 | cambio pending | il destinatario annulla; il richiedente annulla; un altro cambio pending su un turno iniziato e `job_swap_expiry()` | `FORBIDDEN`; `cancelled`; `cancelled` + `swap_cancelled` a entrambi |
| TC-356 | Luca chiede a Sara | Scegli; Sara apre Turni | toast "Richiesta inviata a Sara Marini"; Luca vede "Cambio in attesa…" con **Annulla richiesta**; Sara vede la richiesta con **Accetta**/**Rifiuta** e il tocco apre M-03 |

### T-22

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-357 | timbrature di s6 e s3 | motivo di 3 caratteri; orario futuro; svuotare l'uscita di s6; sovrapposizione; pause fuori; togli il flag; Sara sulla propria con Massimiliano attivo; Luca | `REASON_REQUIRED`; `FUTURE_TIME`; `VALIDATION` × 3 (con l'elenco delle pause); `admin_corrected`, `corrected`, `time_entry.corrected` con before/after; `SELF_DECISION`; `FORBIDDEN` |
| TC-358 | s3 con la sola timbratura di Luca aperta | admin corregge con l'uscita | servizio `closed` nella stessa transazione |
| TC-359 | ottobre senza timbrature aperte | Luca chiude; admin chiude; riapre senza motivo; riapre; richiude; con ottobre chiuso `punch_in` offline, `save_shift`, `resolve_out_of_zone` | `FORBIDDEN`; chiuso con `month.closed`; `REASON_REQUIRED`; `month.reopened`; stessa riga aggiornata; `MONTH_CLOSED` (dalla coda `{ ok: false }` e notifica admin) |
| TC-360 | seed | Luca; admin senza filtri e con ogni stato | `FORBIDDEN`; righe e totali operatore × progetto; filtri `out_of_zone`, `open`, `end_requested`, `corrected`, `closed_by_tl`, `clock_skew`; `worked_min` = `fn_work_minutes` |
| TC-361 | adesso sab 28 10:00; richiesta di Luca con TL uscito | Ore | card "Richieste di fine in attesa" con Conferma; Correggi con motivo; riga grigia "servizio mai aperto" per s4 |
| TC-362 | seed | filtri Operatore e Stato | riquadri; URL con `?op=&status=`; "{n} di {tot} timbrature"; **Conferma fine**; chip di stato |

### T-23

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-363 | admin aal2, aal1, operatore | export di novembre in Excel e PDF; export dal 10 al 20 novembre | Excel con operatore × progetto e dettaglio; PDF con intestazione, periodo, tabella, totali; `hours.exported` solo per il mese intero; aal1 e operatore `FORBIDDEN` |
| TC-364 | seed | Report | mese corrente di default; ore nette per operatore × progetto, colonna Totale, riga "Totale progetto" |

### T-24

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-365 | un payload per ogni `kind` di 11 | `notificationContent(kind, payload, platform)` | titolo e testo di 11; Android `ephorax://{percorso}`, PWA `{APP_URL}/{percorso}`; per `chat_message` e `sos` nessun luogo; chat troncata a 100 caratteri |
| TC-366 | servizi Expo e Web Push finti; token Android, web e uno non valido | chiamata senza header segreto; con header | 401; Android con titolo, testo e priorità; web con `data.url`; `pushed_at` impostato; token non valido cancellato |
| TC-367 | Luca | registra due volte, piattaforma non valida, cancella quello di un altro, cancella il suo | una riga aggiornata; `VALIDATION`; nessun effetto; cancellato |
| TC-368 | notifiche di Luca e Marco | Luca con gli id di entrambi; poi `p_all` | lette solo quelle di Luca |
| TC-369 | webhook configurato | insert di una notifica | richiesta `pg_net` verso la funzione `push` con l'header segreto |
| TC-370 | scenario con le RPC delle fasi 0-1 | dopo ogni RPC | nessuna riga di `notifications` con `profile_id` = attore |
| TC-371 | Luca con 3 notifiche non lette | campanella → M-21 → tocco → Segna tutte come lette | pallino sulla campanella; non lette in grassetto; il tocco apre il link e la segna letta; tutte lette |
| TC-372 | PWA servita come sul Worker (fallback SPA) | push simulata; clic; apertura diretta di `/turni/{id}` e `/sos/{id}` | notifica mostrata sempre; il clic apre `data.url`; nessun 404 |
| TC-373 | permesso negato | Timbra | riquadro rosso fisso "Notifiche spente: non riceverai SOS e conferme del team leader" con **Attiva** |

### T-25

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-375 | certificazioni che scadono tra 30, 29, 7, 0 giorni e una K9 | `job_cert_expiry()` alle 08 e alle 09 di Roma, due volte | `cert_expiring` a chi ha la certificazione (non agli admin, D-59) per 30, 7, 0; niente per 29 e K9; niente alle 09 e alla seconda esecuzione |
| TC-427 | scadenze nei prossimi 30 giorni; `cert_summary_weekday` lunedì, poi mercoledì | `job_cert_expiry()` lunedì alle 08 due volte; martedì e mercoledì | un `cert_expiring_summary` a ogni admin con il numero delle scadenze, niente agli operatori, niente alla seconda esecuzione; con mercoledì: martedì niente, mercoledì sì (D-59) |
| TC-376 | migrazioni applicate | si legge `cron.job` | un job per ogni funzione `job_*` con la frequenza di 07 |
| TC-377 | 25/10/2026, due ore UTC che a Roma sono le 08 | `job_cert_expiry()` a entrambe | una sola esecuzione (`job_runs`) |
| TC-378 | adesso gio 26 23:31 | Marco su Timbra; Giulia su Servizio | Marco: "Il turno doveva finire alle 19:30…" con **Termina ora** e **Sto ancora lavorando** (nasconde per 30 min); Giulia: "Servizio oltre la fine presunta di 4 ore…" |
| TC-423 | `client_ops` di 31 e 29 giorni fa | `job_cleanup_ops()` | cancellata solo la prima |

### T-26

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-379 | scenario con le azioni di R-90 su s3 e su un altro turno | `shift_history(s3)` da Giulia; da Luca su s5 | righe solo di s3, in ordine decrescente, con i testi di R-90; Luca su s5 `FORBIDDEN` |
| TC-380 | una riga per ogni `action` di R-90 | `auditText` | testo della tabella R-90 con i segnaposto; chip "Su sé stesso" con `self_decision` |
| TC-381 | registro con azioni diverse | filtri per azione, persona, periodo; pannello di un turno | elenco cronologico filtrato; Transizioni nel pannello A-03 |

### T-30

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-383 | Luca senza turno attivo | percorso diverso; importo 0 e 500001; progetto non suo; VIP-A; `device_at` 30/11 23:30 Roma inviato l'1/12; `device_at` futuro | `VALIDATION` × 4; spesa e nota del mese creata; `spent_on` = 30/11 nella nota di novembre; `FUTURE_TIME` |
| TC-384 | nota di ottobre di Giulia inviata | `add_expense` di ottobre con `p_offline = true` | `{ ok: false, error: REPORT_LOCKED }`, nessuna notifica (D-68), riga in `client_ops` |
| TC-385 | spesa di Luca in bozza; spesa di Giulia inviata | Marco cancella quella di Luca; Luca la sua; Giulia la sua | `FORBIDDEN`; cancellata e il file diventa cancellabile; `REPORT_LOCKED` |
| TC-386 | adesso lun 30/11 | nota vuota; nota di un altro; nota di Luca; reopen di una `sent`; reopen di una `rejected` | `REPORT_EMPTY`; `FORBIDDEN`; `sent` con righe `sent`, nessuna notifica (D-68), `expense_report.sent`; `INVALID_STATE`; `draft` con righe `draft`, `expense_report.reopened` |
| TC-387 | righe approvate e rifiutate, VIP e non; foto 4000×3000 | `totals`; `compressReceipt` | da rimborsare e da fatturare come R-76; JPEG lato lungo 1600, qualità 0.7 |
| TC-388 | Luca con la nota di novembre in bozza; Giulia con nota di ottobre inviata; Sara senza spese di novembre | Spese il 26/11 e l'1/12 | totale e chip; nessun promemoria il 26/11; l'1/12 "Hai 1 spese di novembre da inviare" con **Invia ora** (D-68); "Inviata {data}…"; "Ancora nessuna spesa."; selettore mese in sola lettura |
| TC-389 | Marco con turno attivo; Luca senza; Sara senza turni recenti | Nuova spesa | "VIP-A · turno in corso, collegato in automatico"; select con i progetti degli ultimi 31 giorni; "Nessun progetto recente: chiedi al coordinatore" |
| TC-390 | Luca offline il 30/11 alle 23:50 | Nuova spesa con foto, poi rete l'1/12 | file caricato e spesa nella nota di novembre |

### T-31

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-391 | nota di ottobre di Giulia `sent` | id di un'altra nota; nessun id; Luca; rifiuto con motivo; decisione su nota non `sent` | `VALIDATION`; `NOTHING_SELECTED`; `FORBIDDEN`; tutte `rejected`, nessuna notifica (D-68), `expense_report.decided`; `INVALID_STATE` |
| TC-392 | spesa in bozza di un operatore collegata a un turno con TL | il TL legge le spese e `service_summary` | la spesa non si vede; `expenses_cents` = 0 (D-68) |
| TC-393 | seed | si cercano `nudge_expense_report`, `job_expense_reminder`, i job pg_cron e le notifiche | non esistono; nessun job sulle spese; nessuna notifica `expense_*` (D-68 S1) |
| TC-394 | note approvate di ottobre | admin aal2 in Excel e PDF; operatore | sezioni "Da rimborsare" e "Da fatturare al VIP", solo approvate, codice scontrino e link al pannello, nessun URL firmato; operatore `FORBIDDEN` |
| TC-395 | Massimiliano sezione admin | Approva → nota di Giulia → togli Taxi → Approva 1 spese; poi tutto approvato | card delle note inviate, nessuna nota in bozza (D-68); totali Selezionate, Da rimborsare, Da fatturare al VIP; scontrino a tutto schermo; card verde "Tutto approvato" |
| TC-396 | Sara admin con nota propria | novembre (solo bozze); Sara apre la propria di ottobre | nessuna nota e nessun sollecito (D-68); la propria in sola lettura con "Serve un altro admin per decidere"; riquadri dei totali |

### T-31b

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-397 | nota `sent` | approvazione; poi un sollecito | una richiesta `pg_net` verso `archive-expense-report` con l'header segreto; nessuna per il sollecito |
| TC-398 | note in bozza, `approved`, `purged` | senza segreto né JWT; operatore; nota in bozza (D-68); nota `purged`; **Genera** da admin aal2 | 401; `FORBIDDEN`; rifiutata; rifiutata; PDF creato |
| TC-399 | nota `ready` | Luca e admin chiamano le due RPC | Luca `FORBIDDEN`; admin segna `archive_downloaded_at` e legge lo stato |
| TC-438 | nota di novembre di Luca in bozza, adesso 30/11 | Luca invia la nota | una richiesta `pg_net` verso `archive-expense-report` con l'id della nota (D-68) |
| TC-439 | nota di ottobre di Giulia inviata, 2 foto | archive-expense-report sulla nota inviata; poi approvata e di nuovo | `sent_pdf_path` = `{mese}/{profile_id}-inviata.pdf` con 3 pagine, `archive_status` resta `none`; poi `archive_path` del PDF finale e il PDF dell'invio cancellato (D-68) |
| TC-400 | `storage_status` con `warn = true` | apertura, X, nuova apertura; caso database | banner "Spazio scontrini: circa {n} giorni rimasti…" con **Vai agli archivi**; la X lo chiude; ricompare alla nuova apertura; "Database quasi pieno: valuta il passaggio a Supabase Pro" |
| TC-401 | file in `receipts` e `archives` | `job_storage_usage()` per 8 giorni con condizione vera | una riga al giorno in `storage_usage`; `storage_low` agli admin una volta a settimana |
| TC-402 | Storage e R2 finti, ultimo backup riuscito ieri | backup; poi restore | solo i file nuovi, cifrati con la chiave pubblica `age`, caricati su R2; `archive_backed_up_at` solo sui PDF caricati; riga `backup` in `job_runs`; il restore decifra e ricarica negli stessi percorsi |
| TC-403 | `.github/workflows/backup.yml` | si legge | cron notturno; `supabase db dump` dal Session pooler in tre file (`--role-only`, schema, `--data-only --use-copy`); compressione e `age` prima dell'upload |
| TC-404 | DB di CI con il seed | dump in tre file e ripristino su un database vuoto con `session_replication_role = replica` in una transazione | stessi conteggi per tabella |
| TC-405 | staging | job di backup | file cifrati su R2, `archive_backed_up_at` e riga `backup` in `job_runs` di staging |

### T-32

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-406 | Luca, Canale K9 e VIP-A · Team | `mark_channel_read` su VIP-A con `p_seen`; sul Canale K9 | `last_read_at` e `last_seen_at`; `FORBIDDEN` |
| TC-407 | VIP-A · Team; Marco con il canale aperto da 30 s | Giulia scrive 150 caratteri | nessuna riga in `notifications`; una richiesta a `push` per i membri tranne Giulia e Marco; testo troncato a 100 caratteri |
| TC-408 | Canale K9; VIP-B con ultimo turno 31 giorni fa | Davide, Luca, admin leggono e scrivono | K9: Davide e admin sì, Luca no; VIP-B: Luca non lo vede più |
| TC-409 | Luca e Giulia in due contesti | Giulia scrive in VIP-A; Luca apre Annunci; offline | il messaggio arriva senza ricaricare; elenco con "Solo lettura" e pallino; "Solo gli admin scrivono negli annunci."; campo disabilitato "Sei offline" |

### T-33

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-440 | sorgenti dell'APK | si leggono canale sos, M-22c, servizio, Shell, app.json e plugin | canale `sos` con `bypassDnd`; M-22c apre l'accesso a Non disturbare, voce in Altro solo su Android; servizio "Ephorax: SOS pronto" durante il turno e fermo fuori; permessi e tipo `specialUse` nel manifest |
| TC-410 | Luca su s3 (TL Giulia); Giulia | Luca senza posizione; Giulia; Luca dalla coda 15 min dopo | `sos` a Giulia, agli admin e agli altri in servizio (Marco; D-69), `sos.sent`; per Giulia agli admin e agli operatori in servizio; `delayed = true` |
| TC-411 | SOS di Luca | Marco (destinatario, non TL né admin); Giulia senza motivo, con motivo corto, con motivo | `FORBIDDEN`; `REASON_REQUIRED`; `REASON_REQUIRED`; chiuso, motivo salvato e nel registro, `sos_resolved` a Luca, agli admin e agli altri destinatari, non a Giulia (D-69 S-6) |
| TC-412 | Luca offline; poi Giulia gestisce | SOS 2 s | "SOS in coda: chiama il 112 se è un'emergenza"; dopo l'invio "Il tuo SOS è attivo."; chiuso da Giulia "Chiuso da Giulia Bianchi alle …" (D-69 S-6); card SOS in Altro |
| TC-429 | 26/11 10:00: Giulia, Marco, Luca in servizio, Davide no; poi solo Luca in servizio | Luca manda un SOS; il 28/11 alle 03 Davide (fuori turno) manda un SOS | `sos` a Giulia, Marco e agli admin, niente a Davide; i destinatari vedono l'SOS; fuori turno: `sos` agli admin e a Luca, `sos_low` a Giulia e Marco; `sos_alerts` con i livelli (D-69 S-1) |
| TC-430 | Luca su Timbra (PWA) | va offline, poi torna online | senza rete la card SOS mostra subito **Chiama 112** (senza tenere premuto); con la rete sparisce (D-69 S-5) |
| TC-431 | SOS di Luca su s3 (Marco in servizio, Davide no) | Marco risponde "forse", poi Rifiuta, poi Accetta; Davide Accetta; dopo Gestito Marco risponde | `VALIDATION`; risposte salvate (vale l'ultima); Davide `FORBIDDEN`; Luca vede chi ha accettato; SOS gestito `INVALID_STATE` (D-69 S-2) |
| TC-432 | Luca manda un SOS (PWA); Marco in servizio su un secondo telefono | Marco apre `/sos/{id}` e tocca **Accetta** | Marco vede "Hai accettato: chi l'ha mandato sa che arrivi."; nella card SOS di Luca "Marco Polo si sta occupando del tuo SOS." (D-69 S-2) |
| TC-433 | SOS di Luca chiuso da Giulia; Marco ha accettato per primo | Davide e Giulia scrivono il report; Marco con 2 caratteri, poi un testo; un admin lo completa | `FORBIDDEN`; `FORBIDDEN`; `VALIDATION`; report di Marco; poi report_by = admin (D-69 S-6) |
| TC-434 | SOS di Davide fuori turno, aperto | un admin scrive il report; Davide chiude il proprio SOS senza motivo | report su SOS aperto `INVALID_STATE`; chiuso da Davide, `sos_resolved` ai 5 destinatari e non a Davide (D-69 S-6) |
| TC-435 | Luca ha mandato un SOS (PWA) | tocca **Chiudi l'SOS** nella card, poi conferma in M-22b | card con "Il tuo SOS è attivo."; dopo la conferma l'SOS è chiuso da Luca e la card non lo mostra più (D-69 S-6) |
| TC-441 | SOS di Luca aperto; Marco destinatario | Luca aggiorna la posizione; Marco la aggiorna; Luca con latitudine 91; Luca dopo la chiusura | posizione e `position_at = app_now()` aggiornate, `sos_events` letto da Marco con la nuova posizione; `FORBIDDEN`; `VALIDATION`; `INVALID_STATE` (D-69 S-8) |
| TC-442 | Luca manda un SOS dalla PWA; Marco apre M-22b su un secondo telefono | la posizione di Luca si sposta di 300 m | la card di Luca mostra "Chi ti aiuta vede dove sei."; entro 30 s la posizione dell'SOS è quella nuova; Marco vede "Ultima posizione aggiornata {n} secondi fa" senza ricaricare (D-69 S-8) |
| TC-443 | sorgenti dell'APK | si leggono Shell, card SOS, servizio, app.json; modo del servizio con turno e SOS | la posizione dal vivo parte dallo Shell e non dalla card, in secondo piano con una lettura singola ogni 10 s; a SOS aperto il servizio è acceso anche fuori turno, con "Il tuo SOS è attivo." / "Chi ti aiuta vede dove sei."; tipo `specialUse` + `location` (D-74), `specialUse` senza permesso di posizione; permesso `FOREGROUND_SERVICE_LOCATION`, `ACCESS_BACKGROUND_LOCATION` sempre bloccato |
| TC-444 | contatore delle pressioni; sorgenti dell'APK (modulo sos-volume, Shell) | 4 pressioni entro 3 s; 3 pressioni; pressioni distanziate; pressioni subito dopo un invio | SOS alla quarta pressione entro 3 s, niente con 3 o distanziate, 10 s di pausa dopo un invio; MediaSession locale attiva a schermo spento o con Ephorax davanti (il volume multimediale torna com'era quando si spegne), dentro un'altra app a schermo acceso i tasti fanno il loro solito lavoro; a schermo acceso prima "Stai attivando SOS"; attivo solo in turno e senza SOS aperto; invio send_sos dalla coda con la posizione |
| TC-445 | Davide in turno su s3 (APK) | schermo spento, 4 pressioni: volume su, giù, su, giù; schermo riacceso | l'SOS parte senza toccare lo schermo: la card mostra "Il tuo SOS è attivo." (D-74) |
| TC-446 | Davide in turno su s3 (APK), Ephorax davanti | 4 pressioni del volume, Annulla; dopo 10 s altre 4 pressioni, Invia SOS | si apre "Stai attivando SOS"; con Annulla niente SOS; con Invia SOS la card mostra "Il tuo SOS è attivo." (D-74, Andrea 08/12) |
| TC-447 | Davide in turno su s3 (APK), Ephorax davanti | 4 pressioni del volume; con "Stai attivando SOS" aperta, altre 4 pressioni entro 5 s senza toccare lo schermo | la schermata si chiude e l'SOS parte: la card mostra "Il tuo SOS è attivo." (D-74, Andrea 08/12) |
| TC-448 | SOS di Luca su s3 aperto; Marco e Giulia (TL) destinatari; Davide no | Marco e Luca chiedono di mandare la diretta; Luca la registra; Marco, Giulia, admin, Davide e Luca chiedono di guardarla; un client legge `sos_live_sessions`; Luca riparte con una nuova diretta, la ferma, la riavvia e chiude l'SOS | solo Luca manda (`FORBIDDEN` per Marco), `live_at = app_now()`; guardano Marco, Giulia e gli admin, `FORBIDDEN` per Davide e per Luca stesso; ognuno usa solo la propria sessione; `sos_live_sessions` non leggibile né scrivibile dai client, anon senza execute; la nuova diretta chiude la vecchia e chi la guardava; a SOS chiuso tutte le sessioni chiuse, `live_at = null`, una richiesta a `sos-live` di chiuderle sull'SFU, poi `INVALID_STATE` per mandare e guardare (D-69 S-9, D-75) |
| TC-449 | Cloudflare Realtime SFU finto, RPC finte | publish, view, answer, leave, stop, close; richieste non valide; RPC che rifiutano; SFU non configurato | l'SFU si chiama solo dopo il sì delle RPC, con il token solo come Bearer e mai nella risposta; tracce locali `audio`/`video` per chi manda, remote per chi guarda, `renegotiate` con la risposta di chi guarda, `tracks/close` con `force`; `close` solo con l'header segreto; `VALIDATION`, `FORBIDDEN`, `INVALID_STATE` senza chiamate all'SFU (D-69 S-9, D-75) |
| TC-450 | PeerConnection e Edge Function finte | SOS aperto o chiuso, app davanti o in secondo piano, APK, iPhone, PWA; vincoli dei media; publish e view | la diretta parte solo dall'APK con SOS aperto e app davanti; 360p a 15 fps, video ≤ 350 kbit/s, audio ≤ 32 kbit/s, telecamera posteriore; offerta con i mid di audio e video e risposta dell'SFU applicata; per chi guarda offerta dell'SFU e risposta con `answer` sulla stessa sessione (D-69 S-9, D-75) |
| TC-451 | sorgenti di app, pannello, Edge Function e deploy | si leggono app.json, Shell, publish, M-22b, LiveView, sos-live, deploy.yml | plugin `@config-plugins/react-native-webrtc`, permessi CAMERA e RECORD_AUDIO, `SYSTEM_ALERT_WINDOW` bloccato; diretta dallo Shell solo a SOS aperto, chiusa all'uscita (tracce ferme, PeerConnection chiusa, `stop`); la PWA non la manda; Guarda e ascolta solo a SOS aperto e mai per chi l'ha mandato, solo ricezione; nessun `MediaRecorder` né `CF_REALTIME` nei client; token da `secrets.CF_REALTIME_TOKEN` (D-69 S-9, D-75) |

### T-34

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-413 | Timbra, Servizio, Nuova spesa | axe-core; zoom del testo al 200% | nessuna violazione grave; pulsanti con etichetta e almeno 44×44; nessun testo tagliato |
| TC-414 | tema scuro | apertura di ogni scheda | colori dai token scuri, nessun bianco fisso |
| TC-415 | finestra 820 pt | Turni e Approva | lista e dettaglio affiancati |

### T-35

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-416 | Luca con dati in ogni tabella | `supabase/scripts/export_person.sql` per Luca | profilo, certificazioni, timbrature, pause, ferie, cambi, spese, note, messaggi, SOS, notifiche di Luca; nessun dato di altri |
| TC-417 | dati di 19 mesi fa in un mese non esportato | `job_retention()` il 1° del mese, due volte; e il 2 | SOS e chat cancellati comunque; spese, note e `audit_log` intatti; una sola esecuzione; il 2 niente |

### T-36

| ID | Dato | Quando | Allora |
|---|---|---|---|
| TC-418 | `.github/workflows/deploy.yml` | si legge | `main` → staging, tag `v*` → produzione; ordine migrazioni → Edge Functions → pannello e PWA; segreti solo da GitHub |
| TC-420 | `min_android_version` sopra la versione installata | apertura dell'APK | foglio "C'è una nuova versione di Ephorax" con **Scarica**, non si chiude |
| TC-421 | `app.json`, `eas.json` | si leggono | profili `staging` e `production` con `buildType: apk`; `googleServicesFile`; solo `ACCESS_FINE_LOCATION` (niente background); testo del permesso di 12 |
