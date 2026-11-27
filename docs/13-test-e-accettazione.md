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
| TC-48 | admin | `nudge_expense_report(p_all)` | notifiche solo a chi ha bozza con righe |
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
| TC-117 | SOS di Luca su s3 | Giulia `resolve_sos`, poi un admin `resolve_sos` | primo: gestito, `sos_resolved` a Luca e agli admin; secondo: `INVALID_STATE` |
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
| TC-71 | Notifica `sos` toccata → M-22b con posizione e **Apri in Mappe** → **Gestito** → card "Gestito da {nome}" |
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
