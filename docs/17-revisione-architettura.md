# 17 · Revisione dell'architettura (26/11/2026)

Revisione completa di `docs/01-16` e del mockup, controllando che siano coerenti tra loro. Gli originali sono in `../_backup-2026-11-26/`: per vedere ogni modifica, `diff -ru _backup-2026-11-26/docs docs`.

Priorità: **P0** = da sistemare prima di scrivere codice (sicurezza o dati sbagliati). **P1** = bug o buco che emerge nei primi ticket. **P2** = incoerenza o rifinitura.

## P0 · Sicurezza e permessi

| # | Problema | Correzione | Dove |
|---|---|---|---|
| 1 | **Un planner poteva farsi admin.** RLS non limita le colonne: la policy "planner aggiorna i campi anagrafici, non `system_role`" non si può scrivere così, e un utente con update sulla propria riga poteva cambiare ruolo, `active`, `is_k9`. | Trigger `guard_profile_update` più `grant update (colonne)`. Il planner non modifica i profili admin. | 03, 04, TC-51, TC-52 |
| 2 | **Le RPC erano eseguibili da `anon`.** In Supabase le nuove funzioni ricevono `execute` per `anon` dai privilegi di default: `revoke ... from public` non basta. | `revoke ... from public, anon` e `alter default privileges`. Le funzioni interne non sono esposte. | 07, 02, TC-55 |
| 3 | **Un utente disattivato poteva ancora leggere tutto** per fino a un'ora (JWT valido): solo le RPC controllavano `active`, le SELECT dirette no. | `auth_role()` NULL per i disattivati, `is_active_user()` in ogni policy, Edge Function `set-user-active` che revoca sessioni e token push. | 03, 07, 15, TC-53 |
| 4 | **MFA incoerente.** Le RPC admin richiedevano `aal2`, ma la sezione admin sul telefono non chiedeva mai il codice: o l'app admin sul telefono non funzionava, o il controllo veniva tolto. Le scritture dirette del pannello (anagrafiche) non lo controllavano. | `is_admin()`/`is_planner()` richiedono `aal2` ovunque. Nuova schermata M-01b. | 03, 08, 15, TC-54 |
| 5 | **La cronologia del turno passava da una vista su `audit_log`.** In Supabase una vista normale salta la RLS: chiunque avrebbe letto tutto il registro, con `before`/`after`. | RPC `shift_history` (solo testo). Regola: ogni vista con `security_invoker = true`. | 03, 05 R-90, 07, TC-58 |
| 6 | **Orario della timbratura scelto dal client.** `device_at` era l'orario ufficiale senza limiti: chiamando l'RPC si poteva timbrare l'entrata all'ora che si voleva. Il controllo dello scarto guardava solo `device_now`. | Orario = `device_at` corretto dello scarto; online si usa l'ora del server se differisce più di 2 min; niente futuro; ordine delle azioni; coda più vecchia di 24 h segnalata. | 05 R-26, 12, TC-92 |
| 7 | **`app_now()` leggeva sempre `app.now`.** Chiunque riuscisse a impostare la variabile poteva spostare l'orologio di tutte le RPC. | Attivo solo con `app.test_mode = 'on'` (test e CI). | 07, 02, 15 |
| 8 | **Chat: impersonazione e membri sbagliati.** La policy di insert non imponeva `author_id = auth.uid()`; `chat_members` non aveva policy; il trigger di iscrizione scattava solo su `insert` (il cambio turno fa `update`, quindi il subentrante non entrava nel canale); nessuno usciva mai; i planner non erano membri ma la matrice diceva che scrivono; gli admin vedevano i canali ma non i messaggi. | Appartenenza calcolata da `is_channel_member()`, `chat_members` solo per lo stato di lettura, insert con `author_id = auth.uid()`. | 03, 04, 07, TC-56, TC-101 |
| 9 | **Scontrini sovrascrivibili.** L'upload permetteva di rimettere un file allo stesso percorso: si poteva cambiare la foto di una spesa già approvata. `receipt_url` come RPC non può esistere (Postgres non firma URL dello Storage) e `delete_expense` non può cancellare il file da SQL. | Niente upsert né update; delete solo dei file non collegati; URL firmato creato dal client, deciso dalla policy del bucket. | 03, 07, TC-59 |
| 10 | **Token push condivisi tra persone.** `token` è unico ma la RLS permetteva di scrivere solo i propri: se sullo stesso telefono entra un altro, la registrazione falliva e la persona precedente continuava a ricevere SOS e notifiche altrui. Nessuna cancellazione al logout. | `register_push_token` sposta il token, `unregister_push_token` al logout. | 03, 07, 08, TC-103 |
| 11 | **Coordinate dei VIP visibili a tutti.** `projects` era leggibile da ogni autenticato, inclusi luogo e coordinate (es. "Residenza Via Verdi"). | Operatore: solo i progetti su cui lavora. | 03, 15, TC-57 |
| 12 | **Decidere su sé stessi.** Sara e Massimiliano sono admin e hanno note spese: un admin poteva approvare la propria nota, le proprie ferie, correggere la propria timbratura; un TL risolvere il proprio fuori zona. | Vietato se c'è un altro admin (default di D-17), altrimenti segnato nel registro. TL fuori zona → admin. | 03, 05, 07, D-17, TC-95, TC-96 |

## P0 · Integrità dei dati

| # | Problema | Correzione | Dove |
|---|---|---|---|
| 13 | **Nota spese bloccata a metà mese.** Inviata il 26 (come nel mockup), nessuna spesa del 27-30 poteva più entrare (`REPORT_LOCKED`). Lo stesso per una spesa offline sincronizzata dopo l'invio. | **Decisa da te**: invio solo dall'ultimo giorno del mese (D-15). `spent_on` = data del telefono, non dell'invio. | 05 R-70, R-74, 06, 07, 08, TC-97 |
| 14 | **"Chiudi per tutti" pagava ore non lavorate.** Chi aveva chiesto di finire alle 11:50 e veniva chiuso alle 19:30 riceveva l'uscita alle 19:30. | Uscita = `end_requested_at` se c'era. | 05 R-32, TC-93 |
| 15 | **Servizio che non si chiude mai.** Se il TL chiudeva per alcuni e usciva, chi restava veniva confermato da un admin ma nessuna RPC chiudeva il servizio. Poteva anche succedere che il TL togliesse la spunta a sé stesso. | Chiusura automatica quando non resta nessuna timbratura aperta (R-32b). Il TL è sempre incluso in "Chiudi per tutti". | 05, 06, 07, TC-94 |
| 16 | **Coda offline rotta.** `start_break`, `end_break`, `request_end` volevano `p_time_entry_id`, che il telefono non conosce se anche l'entrata è in coda. L'idempotenza c'era solo su timbrature e pause: un `end_break` ripetuto dava errore pur essendo riuscito. Un SOS in coda poteva partire due volte. | Le RPC usano `p_shift_id`; tabella `client_ops` per tutte le RPC della coda; `client_op_id` su `sos_events`. | 04, 05 R-26, 07, 12, TC-90, TC-91 |
| 17 | **Coda inviata con l'utente sbagliato.** Se un'altra persona entrava sullo stesso telefono, la coda della precedente partiva con la sessione nuova: timbrature a nome di un altro. | `profile_id` in `outbox`, conferma all'uscita con coda piena. | 12, 08, TC-62b |
| 18 | **Due timbrature aperte contemporaneamente** erano possibili (indice non unico). E una timbratura aperta oltre la finestra R-20 spariva da Timbra ("Nessun turno adesso"). | Indice unico `one_open_entry_per_person`; il turno della timbratura aperta è sempre il turno corrente. | 04, 05 R-20, TC-102 |
| 19 | **Modificare un turno già timbrato.** `save_shift` poteva togliere chi aveva già timbrato (timbratura orfana), cambiare progetto, toccare un mese chiuso; due planner (pannello e telefono) si sovrascrivevano in silenzio; i cambi in attesa restavano su un turno cambiato. | `ASSIGNMENT_HAS_ENTRY`, `MONTH_CLOSED` anche sui turni, `STALE` con `updated_at`, cambi annullati. | 05 R-16, 06, 07, TC-98…TC-100 |
| 20 | **Cambio turno con cane del pool e subentrante non K9.** La regola bloccava solo se il turno "richiede K9": altrimenti il cane restava sul turno con un conduttore non K9. Il mockup invece blocca sempre. Si poteva anche cedere un turno dopo averci già timbrato (la finestra apre 2 ore prima). | Allineato al mockup; vietato se chi chiede ha già timbrato; controlli completi all'accettazione. | 05 R-60, R-62, R-64 |
| 21 | **K9 salvato due volte.** `profiles.is_k9` e la certificazione `k9` erano indipendenti; nel mockup sono la stessa cosa. | `is_k9` derivato dal trigger `sync_is_k9`. | 04, 08, 09 |
| 22 | **Correzioni che rompono le pause.** Correggere l'entrata o l'uscita poteva lasciare pause fuori dalla timbratura o sovrapporre timbrature; un admin poteva "riaprire" una timbratura svuotando l'uscita. | Vincoli espliciti in R-36 e R-40. | 05 |
| 23 | **Le anagrafiche non finivano nel registro.** Le modifiche dirette del pannello (profili, certificazioni, cani, progetti, impostazioni) non passavano da RPC, quindi senza autore: contro il principio 4. Il mockup invece le registra. | Trigger `audit_master_data`. | 04, 05 R-90, 15 |

## P1 · Buchi nelle API e nei flussi

| # | Problema | Correzione | Dove |
|---|---|---|---|
| 24 | `admin_create_user` era una RPC che chiamava una Edge Function: Postgres non può aspettarla in modo affidabile dentro una transazione. Mancavano disattivazione e reinvio invito. | Edge Functions `invite-user` (anche `resend`) e `set-user-active`, chiamate dal pannello. | 07, 09, 14 |
| 25 | Realtime: `breaks` non aveva `shift_id`, quindi il filtro della scheda Servizio era impossibile. Timbra si abbonava all'id della propria timbratura, che offline non si conosce; nessun abbonamento per sbloccare "Servizio non ancora aperto". | `breaks.shift_id`/`profile_id`, filtri nuovi. | 04, 07 |
| 26 | Entrata offline prima dell'apertura del servizio: veniva rifiutata e le ore di quella persona andavano perse. | Ritenta finché il servizio è aperto, orario non prima dell'apertura (default di D-18). | 05 R-21, 12 |
| 27 | Errore definitivo in coda: le azioni successive dello stesso turno fallivano una per una con più riquadri rossi; `failed_ops` non era definita. | Scarto delle azioni dipendenti, tabella `failed_ops`, notifica `punch_rejected`. | 12, 11 |
| 28 | La richiesta di fine turno in pausa lasciava la pausa aperta fino alla conferma. | `request_end` chiude la pausa. | 05 R-25, 06, 07 |
| 29 | Il fallback "agli admin" di R-30 non era nella matrice (admin = "TL") e D-09 rimandava alla scheda Ore, che non mostrava le richieste. | Matrice corretta; stato "Fine richiesta" in M-27 e A-09. | 03, 08, 09, 07 |
| 30 | Planner sul telefono: nessuna barra di schede definita; nel pannello poteva vedere azioni non sue (approvare ferie, scheda Spese, ruolo). | Schede planner e limiti nel pannello. | 08, 09 |
| 31 | Il destinatario di un cambio non vedeva il turno che gli veniva chiesto (RLS solo su `is_on_shift`), né i nomi dei colleghi in Annunci e K9 (`profiles` limitata). | `can_see_shift()`, vista `profile_directory` senza telefono e email. | 03 |
| 32 | `save_service_report` "solo chi era TL alla chiusura": nessun campo lo salvava. | `shifts.service_closed_by`. | 04, 07 |
| 33 | Mancavano `mark_channel_read`, `unregister_push_token`, i permessi di `service_summary`, `my_shift_report`, `swap_candidates`; i controlli di stato su `decide_leave`, `decide_expense_report`, `respond_swap`. | Aggiunti. | 07 |
| 34 | `export-expenses` metteva nel file URL firmati: scadono dopo 10 minuti, o se lunghi girano in un file condiviso. | Codice scontrino e link al pannello. | 07 |
| 35 | Job: Edge Functions chiamate da pg_cron senza bisogno, senza protezione dai doppi invii (cambio d'ora, riavvii); webhook `push` senza segreto. | Funzioni SQL `job_*`, tabella `job_runs`, header `PUSH_WEBHOOK_SECRET`. | 07, 11, 02 |
| 36 | Push chat "non se la chat è aperta (presenza Realtime)": una Edge Function non legge la presenza. | `chat_members.last_seen_at`. | 04, 07, 11 |
| 37 | Conservazione: il job cancellava le timbrature dopo 18 mesi, ma gli orari di lavoro possono dover restare più a lungo, e la cancellazione non si annulla. Il registro, che non si cancella mai, poteva contenere coordinate. | Default conservativo: dopo 18 mesi si tolgono solo coordinate, SOS e chat (D-21). Niente coordinate nel registro. | 05 R-95, 15, 16 |
| 38 | SOS "ignora il silenzioso": su iPhone serve un permesso speciale di Apple. Un SOS in coda poteva arrivare ore dopo senza dirlo; se lo mandava il TL lo riceveva lui stesso. | D-20, flag `delayed`, destinatari corretti. | 05 R-85, 11, 16 |

## P2 · Incoerenze tra documenti e mockup

| # | Problema | Correzione | Dove |
|---|---|---|---|
| 39 | "Adesso" del seed = 07:26, ma Marco (07:28) e Luca (07:31) avevano entrate nel futuro; TC-35 (arrivo corretto alle 07:35) sarebbe fallito con `FUTURE_TIME`. | "Adesso" = 07:40, anche nel mockup. | 04, 13, mockup |
| 40 | TC-23 e TC-24 usavano s3, che nel seed è già aperto e dove Giulia ha già timbrato; TC-60 usava Davide, che non ha timbrature aperte. | TC-23/24 su s4 venerdì, TC-60 con Marco. | 13 |
| 41 | Nel mockup la spesa Pasti di Giulia è collegata a s3, ma la sua nota risulta inviata prima della sua entrata. | Nel seed la spesa non è collegata al turno. | 04 |
| 42 | Vincolo dell'override del luogo: il commento diceva "tutti e tre" ma i campi sono quattro e il nome era escluso. | Vincolo su tutti e quattro, raggio controllato. | 04 |
| 43 | `month_closures` con chiave sul mese: richiudere un mese riaperto avrebbe dato errore di chiave duplicata. | Si aggiorna la stessa riga, storia nel registro. | 04 |
| 44 | Ferie: richieste sovrapposte possibili; l'annullamento cancellava la riga senza traccia. | Controllo di sovrapposizione, stato `cancelled`. | 04, 05, 06 |
| 45 | `expenses.profile_id` poteva differire dal proprietario della nota; `receipt_path` non legato al proprietario; nessun indice su spese, cambi, ferie, registro per turno. | FK composta, check sul percorso, indici. | 04 |
| 46 | Più "conduttori principali" per lo stesso cane; certificazione senza data con `has_expiry`. | Indice e trigger. | 04 |
| 47 | Registro: mancavano molte azioni (fine negata, cambi chiesti/rifiutati, ferie chieste, note inviate, SOS, utenti, anagrafiche, parametri). | Aggiunte in R-90. | 05 |
| 48 | Route mancanti per i deep link `sos/{id}` e `altro/certificazioni`. | Aggiunte. | 02 |

## Decisioni nuove

D-15 è stata decisa (invio solo a fine mese). D-16…D-21 sono aperte in `16-decisioni-aperte.md`, ognuna con un default già scritto nei documenti. Quelle che conviene confermare presto: **D-17** (decidere su sé stessi) e **D-21** (per quanto tenere le ore, da chiedere al consulente del lavoro).

## Aggiornamento del 26/11/2026, dopo le risposte di Andrea

Andrea ha risposto alle decisioni aperte (dettagli in `16`). Cambia il punto 37: **D-21** è decisa, le ore si cancellano dopo 18 mesi. D-04: le spese restano e se ne fa una copia locale periodica (export ZIP degli scontrini). D-07: un cane personale ha come unico conduttore il proprietario. D-09: le richieste di fine non confermate vengono ripetute ogni 30 minuti a TL e admin. D-13: solo italiano nel primo rilascio. Poi: D-17 confermata; D-02 decisa, iPhone come PWA dallo stesso codice Expo (compromessi in `02`). D-22 decisa il 27/11: pannello e PWA su Cloudflare. D-08 decisa il 27/11: il ruolo planner è stato tolto da tutti i documenti (restano admin e operatori). Le parti di questo documento che parlano di planner valgono ora per gli admin.

Il 27/11, dopo D-22: `02` ha una sezione **Rilascio** (deploy con GitHub Actions e `wrangler`, ordine migrazioni → Edge Functions → pannello e PWA, limiti del piano Free) e la tabella **Ambienti** con i Worker di staging e produzione su `*.workers.dev`; aggiornati T-01, T-07, T-36, i controlli prima del rilascio e la sicurezza (segreti di CI, intestazioni HTTP, APK).

Il 27/11, per restare su Supabase Free (proposta di Andrea): D-04 aggiornata con l'archivio PDF mensile degli scontrini e la cancellazione delle foto dopo conferma (R-78), il banner di spazio in esaurimento (R-79), il backup notturno cifrato del database (`02`, `15`), il ticket T-31b e la domanda al commercialista D-23.

Il 27/11 è stata fatta una **seconda revisione**, che parte da qui e va oltre: limiti reali dei piani gratuiti, email di sistema, indirizzo della PWA, backup dei file, nuovi casi limite. Registro dei problemi #49…#88 e decisioni D-24…D-27 (D-24 decisa da Andrea il 27/11) in `18-seconda-revisione.md`. Alcuni punti di questo documento sono stati superati lì: il backup del database ora è in tre file e comprende anche i file (punto della riga sopra), e l'export ZIP degli scontrini di D-04 è sostituito dallo ZIP dei PDF creato dal pannello.

## Cosa non è cambiato

Stack, struttura del repository, design system, schermate e testi esistenti restano com'erano. Il mockup è cambiato solo nell'ora iniziale (07:40); il resto del comportamento nuovo (invio a fine mese, chiusura automatica, ecc.) vale dai documenti, che vincono sul mockup.
