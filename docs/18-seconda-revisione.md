# 18 · Seconda revisione (27/11/2026)

Revisione completa di `docs/01-17` e di `CLAUDE.md`. Parte dal punto in cui si ferma `17-revisione-architettura.md` e va oltre: i 48 punti di allora non sono stati ridiscussi. Questa volta i documenti sono stati confrontati con:

- i **limiti reali dei piani gratuiti** (Supabase Free, Cloudflare Workers Free, R2);
- il comportamento reale di una **PWA su iPhone** (indirizzo, notifiche, link, storage);
- i **casi limite** che la prima revisione non copriva (servizio chiuso a metà, TL senza rete, admin che si chiude fuori, rifiuti dalla coda offline).

Il mockup **non** è stato toccato: è servito solo come riferimento. Gli originali dei documenti sono in `../_backup-docs-2026-11-27/`. Per vedere ogni modifica: `diff -ru _backup-docs-2026-11-27/docs docs` e `diff _backup-docs-2026-11-27/CLAUDE.md CLAUDE.md`.

Priorità, come in `17`: **P0** = da sistemare prima di scrivere codice. **P1** = bug o buco che emerge nei primi ticket. **P2** = incoerenza o rifinitura. I numeri continuano quelli di `17`.

## P0 · Prima di scrivere codice

| # | Problema | Correzione | Dove |
|---|---|---|---|
| 49 | **Le email di invito e di reset non sarebbero arrivate.** L'SMTP predefinito di Supabase invia solo agli indirizzi dei membri del team Supabase, con poche email all'ora: nessun operatore avrebbe ricevuto l'invito. | SMTP personalizzato in Supabase Auth con la casella `noreply@k9pro.it` di Aruba (D-27), limite di invio in Auth → Rate Limits, testi delle email in italiano. Prova di consegna a Gmail e Outlook. | 02, 15, 16 D-27, 13, 14 T-08 e T-36 |
| 50 | **"Il dominio si aggiunge dopo con un CNAME su Aruba" è falso**, e cambiare indirizzo dopo è caro. Cloudflare collega un dominio a un Worker solo se il DNS di quel dominio è su Cloudflare. In più, su iPhone l'indirizzo è l'identità della PWA: cambiarlo obbliga ogni operatore a reinstallarla, rifare l'accesso e ridare i permessi, e la coda offline resta sul vecchio indirizzo. | L'indirizzo si sceglie **prima** della prima installazione (D-24). Deciso da Andrea il 27/11: `*.workers.dev` per sempre, con il sottodominio dell'account Cloudflare scelto prima del primo deploy e mai cambiato (#88). Le alternative (DNS di k9pro.it su Cloudflare, dominio separato) restano descritte in `02`. | 02, 16 D-24 e D-22, 13, 14 T-36 |
| 51 | **I file non avevano backup.** Il backup notturno copiava solo il database, che contiene i metadati dei file ma non i file. Perso il progetto, sarebbero spariti tutti gli scontrini non ancora archiviati e i PDF non scaricati. In più la cancellazione delle foto (R-78) si fidava solo del "PDF scaricato": un PDF salvato male sul computer dell'admin era l'unica copia. | Il job notturno copia su R2, cifrati con `age`, i file nuovi di `receipts` e `archives` (`supabase/scripts/backup-storage.ts`) e segna `archive_backed_up_at`. La cancellazione delle foto richiede PDF scaricato **e** copiato dal backup. Conservazione su R2: scontrini 400 giorni, PDF per sempre. Procedura di ripristino con `restore-storage.ts`. | 02, 03, 04, 05 R-78, 06, 07, 09 A-10, 13 TC-107b, 14 T-31b, 15 |
| 52 | **Il backup del database avrebbe salvato solo lo schema, e non si sarebbe nemmeno collegato.** `supabase db dump` senza opzioni esporta solo lo schema, senza dati. E sul piano Free la connessione diretta al database è solo IPv6, mentre i runner di GitHub Actions non hanno IPv6. | Connessione dal **Session pooler** (IPv4) e tre file: ruoli (`--role-only`), schema, dati (`--data-only --use-copy`, compresi gli utenti di Auth). Dump giornalieri 30 giorni, quello del primo del mese 13 mesi. Ripristino con `psql` in una sola transazione. | 02, 15 |

## P1 · Bug e buchi dei primi ticket

| # | Problema | Correzione | Dove |
|---|---|---|---|
| 53 | **Dopo un "Chiudi per tutti" parziale il report del servizio non si poteva salvare.** `save_service_report` voleva `service_closed_by` e il servizio `closed`; ma se qualcuno resta, il servizio resta aperto e alla fine lo chiude un admin confermando l'ultima uscita. Il TL non avrebbe mai potuto scrivere le note. | Nuova colonna `shifts.report_owner_id`: la imposta `close_service` (anche con il servizio ancora aperto), la chiusura del TL rimasto solo, o R-32b se è vuota. Il report si salva appena c'è un autore. | 04, 05 R-31, R-32, R-32b, R-34, 06, 07, 08 M-08, 13 TC-110 |
| 54 | **Il PDF di archivio avrebbe superato il limite di CPU** delle Edge Functions (2 s): ridurre 30 foto a 1000 px vuol dire decodificarle e ricomprimerle (`imagescript`, che in più non era nello stack). Anche `pdfmake` in Deno ha bisogno dei file dei font dal file system. | PDF con **pdf-lib**, che incorpora i JPEG così come sono, senza ricodifica: nel PDF c'è la stessa foto salvata dall'app (1600 px), quindi niente perdita di leggibilità. Un PDF per chiamata. Lo ZIP dei PDF lo crea il browser del pannello (`client-zip`). D-23 aggiornata. Da misurare in T-08. | 02, 05 R-78, 07, 16 D-23, 14 T-08 |
| 55 | **La "scadenza per inattività di 30 giorni" della PWA non esiste sul piano Free**: in Supabase è una funzione dei piani a pagamento, e i refresh token non scadono. | L'app esce da sola se non è stata aperta da `settings.pwa_inactivity_days` (30) giorni. Logout remoto con `set-user-active` invariato. | 04, 08, 15 |
| 56 | **Le push Android non sarebbero arrivate.** Expo Push consegna su Android tramite Firebase Cloud Messaging: servono un progetto Firebase, `google-services.json` e la chiave FCM v1 caricata su EAS. Non era scritto da nessuna parte. | Aggiunto a Rilascio (una volta, prima del primo build), alla prova tecnica T-08 e ai ticket T-24 e T-36. | 02, 14 |
| 57 | **Le mappe non avevano una libreria che funzionasse.** M-03 chiedeva react-native-maps, che non è nello stack e non funziona sulla PWA; il pannello chiedeva una "mappa per scegliere il punto" senza dire con cosa. | D-25: sul telefono nessuna mappa, schema SVG del raggio e **Apri in Mappe**; nel pannello Leaflet con le tile di OpenStreetMap (senza chiave), CSP aggiornata, niente ricerca di indirizzi per non mandare fuori il luogo del VIP. | 02, 08 M-03, 09 A-13, 10, 15, 16 D-25, 14 T-12 |
| 58 | **Mancava la schermata per chi riceve un SOS.** La rotta `sos/[sosId]` c'era, ma senza contenuto; `resolve_sos` non aveva un pulsante e chi aveva mandato l'SOS non sapeva se qualcuno se ne occupava. | Nuova M-22b (chi, quando, turno, precisione, **Apri in Mappe**, **Chiama**, **Gestito**), notifica `sos_resolved` a chi l'ha mandato e agli altri destinatari, Realtime su `sos_events`, stati dell'SOS in `06`. | 03, 05 R-85, 06, 07, 08, 11, 13 TC-71 e TC-117, 14 T-33 |
| 59 | **I link delle notifiche non funzionavano sulla PWA.** `ephorax://` esiste solo nell'APK; un indirizzo come `/turni/{id}` su un sito statico dà 404; e iOS revoca l'iscrizione a chi riceve push senza notifica visibile. | Web Push con `data.url` = indirizzo della PWA + percorso, apertura dal service worker; export a pagina singola e `not_found_handling = 'single-page-application'`; ogni push mostra sempre una notifica. | 02, 07 `push`, 11, 13 |
| 60 | **Ferie approvate impossibili da annullare.** D-16 dice "solo tramite il coordinatore", ma non c'era né la funzione né il pulsante. | R-52 e RPC `revoke_leave` (admin, motivo obbligatorio, solo ferie non ancora finite, mai le proprie), notifica `leave_revoked`, registro `leave.revoked`, pulsante **Annulla** in A-08, testo in M-19. | 03, 04, 05, 06, 07, 08, 09, 11, 13 TC-111 e TC-89 |
| 61 | **Un admin poteva chiudere fuori tutti, sé compreso.** "Un altro admin azzera l'MFA" non aveva una funzione; niente impediva di disattivare sé stessi o l'ultimo admin; se l'unico admin perdeva il telefono dell'autenticatore, nessuno sapeva come rientrare. | Edge Function `reset-mfa` (mai su sé stessi); errore `LAST_ADMIN` in `set-user-active` e nel trigger `guard_profile_update`; recupero dell'unico admin dalla dashboard di Supabase; raccomandazione di tenere almeno due admin con MFA. | 03, 04, 05 R-90, 07, 08 M-01b e M-28, 09 A-06 e A-13, 15, 13 TC-115 |
| 62 | **Il seed violava R-74.** Le note di Sara e Giulia risultavano inviate giovedì 26/11, ma una nota si invia solo dall'ultimo giorno del mese (D-15). | Nel seed sono note di **ottobre**, inviate sabato 31/10 e in attesa di decisione, con le righe datate ottobre; a novembre solo bozze. Sempre 6 spese. | 04, 13 TC-96, TC-97, TC-106 |
| 63 | **Il registro sarebbe fallito sulle anagrafiche con chiave testuale.** `audit_log.entity_id` era `uuid`, ma il trigger di audit scrive anche `settings` (chiave `key`), `certification_types` e `project_types` (`code`) e `month_closures` (`month`, una data). | `entity_id text`. La cronologia del turno filtra per `entity_id` del turno. | 04, 05 R-90, 13 TC-113 |
| 64 | **R-95 chiedeva che "l'export delle ore esista", ma nessuno lo registrava**, e la cancellazione di dati di mesi chiusi contraddiceva R-41 senza dirlo. | `export-hours` scrive `hours.exported` per ogni mese intero; il job cancella le ore solo dei mesi chiusi ed esportati (dopo l'ultima riapertura), altrimenti manda `retention_blocked`; registro `retention.purged`; eccezione scritta in R-41. | 05 R-41, R-90, R-95, 07, 09 A-11, 11, 15, 13 TC-114 |
| 65 | **I nomi in chat, in Annunci e tra i candidati al cambio non si sarebbero visti.** `profile_directory` era una vista `security_invoker`: applicando la RLS di `profiles`, ognuno avrebbe visto solo sé stesso e i colleghi di turno. | Funzione `security definer` `profile_directory()` che restituisce a ogni utente attivo nome, K9, `works_shifts` e stato di tutti i profili (anche disattivati, per i vecchi messaggi), mai telefono ed email. | 03, 15, 13 TC-118 |
| 66 | **Nessuna prova delle parti più rischiose prima di costruirci sopra**: push sulla PWA di un iPhone reale, `web-push` nel runtime Deno, FCM, PDF entro 2 s di CPU, pannello statico con le intestazioni, consegna delle email, ripristino del backup. | Nuovo ticket **T-08 Prove tecniche** in Fase 0, con i numeri misurati da scrivere in `02`. | 14, 02 |
| 67 | **Il TL poteva passare il ruolo a chi stava già per uscire.** Il nuovo TL, con una richiesta di fine in attesa, sarebbe uscito subito e nessuno avrebbe più confermato le richieste degli altri. | Escluso dalla select; `transfer_team_leader` risponde `INVALID_STATE`; se tutti hanno chiesto di finire resta solo "Chiudi per tutti". | 03, 05 R-31, 07, 08 M-10, 13 TC-112 e TC-72 |
| 87 | **I rifiuti dalla coda offline non potevano né scrivere il registro né avvisare nessuno.** Un `raise` annulla tutta la transazione: il registro `punch.rejected` e le notifiche `punch_rejected` ed `expense_late` promessi da R-41, R-74 e `12` non sarebbero mai stati salvati. | Regola 8b in `07`: dalla coda (`p_offline = true`) un rifiuto definitivo non solleva l'errore ma salva registro, notifiche e `client_ops` e risponde `{ ok: false, error }`. `p_offline` aggiunto ad `add_expense`; il client gestisce `ok: false`. | 05, 07, 12, 13 TC-116 |
| 88 | **Il sottodominio di Cloudflare si sarebbe fissato per caso.** T-36 diceva di sceglierlo prima della distribuzione, ma T-07 pubblica già il pannello di staging su `<account>.workers.dev`, e staging e produzione usano lo stesso sottodominio. In più niente diceva che anche il nome del Worker fa parte dell'indirizzo della PWA. Trovato dopo la decisione D-24 del 27/11. | Il sottodominio si sceglie prima del primo deploy in T-07 (meglio il nome dell'azienda); T-36 controlla solo che sia quello. I Worker di produzione `ephorax-app` ed `ephorax-admin` non si rinominano e hanno `"workers_dev": true` esplicito. | 02, 13, 14 T-07 e T-36, 16 D-24 |

## P2 · Incoerenze e rifiniture

| # | Problema | Correzione | Dove |
|---|---|---|---|
| 68 | La generazione del PDF partiva da un "Database webhook quando lo stato passa ad approved": i webhook della dashboard non filtrano una transizione e sarebbero scattati a ogni update della nota (es. un sollecito). | Trigger `archive_on_approve` con `when (...)`, `pg_net` e segreto da Vault; se fallisce, "Da generare" con **Genera** in A-10. | 04, 05 R-78, 06, 07, 09 |
| 69 | TC-109 aveva il conto sbagliato: 900 MB con 60 MB al mese lasciano 2,07 mesi, quindi l'avviso scattava solo per la regola dell'80%. E con pochi giorni di misure R-79 avrebbe stimato una crescita enorme. | TC-109 rifatto (700 MB, 200 MB al mese), TC-109b per l'80%, TC-109c per i primi giorni; in R-79, sotto i 30 giorni di misure vale solo l'80%. | 05 R-79, 13 |
| 70 | In `15` l'ultima riga di Conservazione diceva che gli scontrini non si cancellano finché il commercialista non conferma, contro R-78. | Sostituita con: PDF di prova approvato dal commercialista prima della prima cancellazione (D-23). | 15 |
| 71 | `export-expenses` con `format: 'zip'` faceva ancora lo ZIP degli scontrini della vecchia D-04. | Tolto: lo ZIP dei PDF lo crea il pannello (R-78). | 07, 17 |
| 72 | Tabelle rotte (Edge Functions in `07` con intestazione doppia e righe staccate, riga del backup fuori tabella in `02`), commenti mescolati nei valori iniziali di `04`, `cron-*` nella struttura del repository (i job sono SQL), TC-103 fuori ordine. | Sistemati. | 02, 04, 07, 13 |
| 73 | L'inglese compariva ancora nonostante D-13: "italiano e inglese" in `01`, Lingua IT/EN in M-18, `{it,en}.json` in `11`, etichette IT/EN in A-13. | Allineati a D-13. | 01, 08, 09, 11 |
| 74 | R-90 chiamava ancora `shift_history` una vista (`17` #5 l'aveva resa una RPC) e filtrava `entity = 'shifts'` senza l'id del turno, quindi avrebbe preso la cronologia di tutti i turni. | RPC, filtro per `entity_id`. | 05 R-90 |
| 75 | D-07 citava R-81b, che non esiste. | R-81. | 16 |
| 76 | T-31 citava `cron-expense-reminder`, che non esiste. | `job_expense_reminder()`. | 14 |
| 77 | `SHIFT_STARTED` e `RECEIPT_REQUIRED` erano definiti ma mai usati. | Usati in `request_swap`, `respond_swap` e `add_expense`. Un errore non può anche annullare la richiesta di cambio: lo fa `job_swap_expiry`. | 05, 06, 07, 13 TC-122 e TC-123 |
| 78 | "Servizio mai aperto" (`06`) non compariva in nessuna schermata. | Stato `never_opened` in `hours_report`, riquadro e filtro in A-09, riga in M-27. | 06, 07, 08, 09, 13 TC-119 |
| 79 | Le notifiche non si cancellavano mai. | 90 giorni (`notification_keep_days`) in `job_cleanup_ops`. | 04, 07, 11, 15, 13 TC-121 |
| 80 | Safari può cancellare i dati della PWA quando lo spazio del telefono è poco, coda offline compresa. | `navigator.storage.persist()` al primo avvio. | 02, 12 |
| 81 | Supabase Free mette in pausa i progetti senza attività per circa una settimana. | Scritto nei limiti: staging andrà in pausa; la produzione va controllata dopo chiusure lunghe (es. agosto). Il backup non impedisce la pausa. | 02 |
| 82 | Un backup fallito poteva passare inosservato (GitHub avvisa solo chi ha modificato per ultimo la pianificazione) e la chiave `age` stava in un posto solo. | `job_backup_check` manda `backup_missing` se manca un backup riuscito da 36 ore, anche se il job non parte affatto; chiave in due posti (gestore di password e copia stampata). | 04, 07, 11, 15, 13 TC-120 |
| 83 | Un admin senza `works_shifts` e senza MFA sarebbe finito in una sezione operatore vuota. | Va subito a M-01b; senza codice può solo uscire. | 03, 08 |
| 84 | In `03` la frase di D-17 mescolava la regola del TL (mai sul proprio fuori zona) con quella degli admin (solo se c'è un altro admin). | Due regole separate, più "su sé stessi mai": disattivarsi, togliersi il ruolo, azzerare il proprio MFA. | 03 |
| 85 | Il commento di `archive_path` includeva il nome del bucket; non era detto se le righe rifiutate finiscono nel PDF. | Percorso senza bucket; nel PDF tutte le righe con il loro stato e tutte le foto, così dopo la cancellazione non si perde niente. | 03, 04, 05 R-78 |
| 86 | Un TL senza rete blocca i colleghi: il servizio si apre solo quando la sua entrata arriva al server. | Scritto in R-21, con la riga per M-05 ("Se il team leader è già arrivato ma è senza rete, il servizio si apre appena il suo telefono si collega.") e la soluzione dell'admin che passa il ruolo (R-13). | 05, 08 |

Rinforzi aggiunti insieme a questi punti:
- `02` ha una tabella **Limiti dei piani gratuiti** (cosa conta per ogni servizio e cosa facciamo), dove T-08 scriverà i numeri misurati.
- `15` ha una sezione **Backup e ripristino**: cosa si salva, per quanto, la chiave, l'avviso, cosa non è nel backup (configurazione di Auth, segreti), la procedura e la prova mensile.
- `CLAUDE.md` ricorda di restare dentro i piani gratuiti.

## Decisioni nuove

Sono in `16`. D-24 è stata decisa da Andrea il 27/11; per le altre vale il default, già applicato in tutti i documenti.

| # | Domanda | Default o decisione |
|---|---|---|
| D-24 | Indirizzo definitivo della PWA, da fissare prima della prima installazione sugli iPhone | **Decisa da Andrea il 27/11:** `*.workers.dev` per sempre, sottodominio dell'account Cloudflare scelto prima del primo deploy (es. `k9pro`) |
| D-25 | Mappe | Telefono: schema SVG e Apri in Mappe. Pannello: Leaflet con OpenStreetMap |
| D-26 | Pannello statico al posto di OpenNext | Sito statico. Si torna a OpenNext solo se servirà codice lato server |
| D-27 | SMTP per le email di Auth | Casella `noreply@k9pro.it` di Aruba. Alternativa: Resend |

## Cosa serve da Andrea (fuori dal codice)

1. **Scegliere il sottodominio dell'account Cloudflare prima del primo deploy** (D-24, decisa il 27/11: `*.workers.dev` per sempre). Meglio il nome dell'azienda (es. `k9pro`, se libero): entra nell'indirizzo della PWA e non si cambia più.
2. **Creare la casella `noreply@k9pro.it` su Aruba** (D-27). La password va solo nelle impostazioni SMTP di Supabase, mai nel repository.
3. **Creare un progetto Firebase** dell'azienda (gratis) per le push Android.
4. **Registrare un metodo di pagamento sull'account Cloudflare** per attivare R2: resta gratis entro 10 GB.
5. **Conservare la chiave privata `age`** in due posti: gestore di password e copia stampata.
6. **Tenere almeno due admin attivi con MFA** e proteggere con MFA l'account Supabase.
7. **Mostrare al commercialista un PDF di prova** (D-23): ora contiene le stesse foto salvate dall'app.

## Cosa non è cambiato

- **Il mockup non è stato toccato.** La copia in `../_backup-mockup-2026-11-27/` è solo di sicurezza e si può cancellare. Dove il mockup è diverso (note inviate il 26/11, mappa nella scheda turno, selettore di lingua), vincono i documenti.
- **I 48 punti di `17` non sono stati ridiscussi.** Dove un punto nuovo ne aggiorna uno vecchio, è scritto in `17`, in fondo all'aggiornamento del 27/11.
- **Le decisioni di Andrea restano.** D-22 (Cloudflare) è precisata da D-24 e D-26; D-16 ora ha la sua funzione (R-52); D-04, D-15, D-17, D-21 sono invariate.
- **Lo stack resta** Expo, Next.js, Supabase e Cloudflare. Cambiano solo: pannello statico (D-26), pdf-lib al posto di pdfmake, `client-zip` per lo ZIP, Leaflet nel pannello (D-25).
