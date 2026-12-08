# 05 · Regole di business

Ogni regola ha un codice `R-xx`. Citalo nei commenti del codice e nei test (`// R-12`). Le costanti vengono da `settings` (vedi `04-modello-dati.md`), mai scritte a mano nel codice.

---

## Tempo e calcoli

**R-01 Fuso orario.** Tutto si salva in UTC e si mostra in Europe/Rome. Il "giorno" di un turno è il giorno locale di `starts_at`. Un turno che passa la mezzanotte appartiene al giorno in cui inizia.

**R-02 Minuti lavorati.**
```
worked = (clock_out_at ?? now) - clock_in_at - Σ (break.ended_at ?? now) - break.started_at
worked = max(0, worked)
```
Funzione pura `workMinutes(entry, breaks, now)` in `packages/shared/src/rules/time.ts`, uguale in SQL (`fn_work_minutes`).

**R-03 Minuti di pausa.** `Σ (ended_at ?? now) - started_at` sulle pause della timbratura.

**R-04 Formato.** Durate: `4 h 18` nelle liste, `4:18` nel timer grande. Importi: `38,00 €`.

---

## Pianificazione e avvisi

**R-10 Il sistema avvisa, non blocca.** `save_shift` salva sempre se i dati sono validi. Se ci sono avvisi e `p_force = false`, restituisce errore `CONFLICTS` con l'elenco. Se `p_force = true`, salva e scrive `shift.forced` nel registro con il numero e il testo degli avvisi.

**R-11 Elenco degli avvisi.** Per ogni assegnazione (operatore `op`, cane `dog`) di un turno con intervallo `[s, e)`, confrontata con gli altri turni **non rimossi** (`deleted_at is null`), escluso il turno stesso. Le soglie (11 ore, 30 giorni) vengono da `settings`:

| Codice | Livello | Condizione | Testo (it) |
|---|---|---|---|
| `overlap` | avviso | `op` ha un altro turno con `s < altro.e` e `e > altro.s` | Già assegnato su {progetto}, {giorno} {inizio}-{fine} |
| `rest` | avviso | nessuna sovrapposizione, ma `s < altro.e + 660 min` e `e > altro.s - 660 min` | Meno di 11 ore di riposo rispetto a {progetto} ({giorno} {inizio}) |
| `leave` | avviso | ferie **approvate** di `op` che toccano un giorno del turno | Ferie approvate {dal} - {al} |
| `cert_missing` | avviso | il tipo di progetto richiede una certificazione che `op` non ha | Manca: {certificazione} |
| `cert_expired` | avviso | la certificazione richiesta scade prima del giorno del turno | {certificazione} scaduto il {data} |
| `cert_expiring` | informazione | scade entro 30 giorni dal turno | {certificazione} scade il {data} |
| `not_k9` | avviso | `dog` valorizzato e `op.is_k9 = false` | Non ha la certificazione K9 |
| `dog_unavailable` | avviso | `dog.status <> 'operational'` | {cane} risulta: {stato} |
| `dog_owned_by_other` | avviso | cane personale di un altro operatore | {cane} è il cane personale di {proprietario} |
| `dog_overlap` | avviso | lo stesso cane è su un altro turno sovrapposto | {cane} è già su {progetto}, {giorno} {inizio} |
| `k9_without_dog` | avviso (sul turno) | `requires_k9` e nessuna assegnazione ha un cane | Turno K9 senza nessun cane assegnato |

Le informazioni (`cert_expiring`) si mostrano ma **non contano** nel numero di avvisi e non richiedono forzatura.

Funzione SQL `fn_conflicts(p_shift_draft jsonb) returns jsonb` usata da `check_conflicts` e `save_shift`. Copia identica in TypeScript `conflicts()` in `packages/shared/src/rules/conflicts.ts`, per mostrare gli avvisi mentre si compila senza chiamare il server a ogni tasto. Il server è quello che conta.

**R-12 Cane personale preselezionato.** Quando si aggiunge a un turno un operatore che ha un cane personale e il turno `requires_k9`, il suo cane è già selezionato. Si può togliere.

**R-13 Team leader.** Un turno ha almeno un operatore (altrimenti `VALIDATION`, come nel mockup: "Aggiungi almeno un operatore") ed esattamente un TL. Se al salvataggio nessuno è TL, diventa TL il primo dell'elenco. Se il TL non può venire, un admin cambia il TL con `save_shift`, anche a servizio aperto: il vecchio TL perde la gestione, il nuovo la prende (notifica `tl_transferred`). Per spostare il flag si toglie prima dal vecchio e poi si mette al nuovo (due istruzioni), altrimenti l'indice `one_tl_per_shift` fallisce.

**R-14 Turno aperto.** `is_open_ended = true`: `ends_at` è la fine presunta. Serve per gli avvisi e per il promemoria R-33. Nell'interfaccia si scrive `07:30 → aperto`.

**R-15 Tipo di turno.** Se il tipo di progetto ha `is_operational = false` (training), il turno ha `kind = 'training'`. Conta come ore, ma è marcato "Training, non operativo".

**R-16 Modifiche e rimozione.** Ogni modifica scrive nella cronologia del turno (vedi R-90): aggiunti, rimossi, orari cambiati. La rimozione è un soft delete (`deleted_at`) e notifica gli operatori assegnati. Un turno con timbrature non si può rimuovere: errore `SHIFT_HAS_ENTRIES`.
Vincoli sulle modifiche:
- `save_shift` riceve `updated_at` letto dal client: se nel frattempo un altro l'ha cambiato, errore `STALE` ("Il turno è stato modificato da un altro. Ricarica.");
- su un turno con timbrature non si toglie una persona che ha timbrato (`ASSIGNMENT_HAS_ENTRY`) e non si cambia progetto;
- un turno del mese chiuso (giorno locale di `starts_at`) non si modifica né si rimuove: `MONTH_CLOSED`;
- se la modifica toglie chi aveva chiesto un cambio, o ne cambia gli orari, le richieste di cambio `pending` sul turno passano a `cancelled` con notifica `swap_cancelled` ai due interessati. Anche la rimozione del turno le annulla.

**R-17 Notifiche di pianificazione.** Alla creazione, notifica `shift_assigned` agli assegnati. Alla modifica di orario o assegnazioni, `shift_changed` agli assegnati prima e dopo.

---

## Timbratura

**R-20 Finestra di timbratura.** Il "turno corrente" di una persona è, in quest'ordine:
1. il turno della sua timbratura aperta, se ce n'è una (anche oltre la finestra: un turno aperto che dura più di 6 ore oltre la fine presunta resta su Timbra);
2. altrimenti il turno non rimosso a cui è assegnata con `starts_at - 120 min ≤ now ≤ ends_at + 360 min`, quello con `starts_at` più vicino a `now`.
Fuori finestra la scheda Timbra mostra "Nessun turno adesso" e il prossimo turno. `punch_in` rifiuta con `NO_CURRENT_SHIFT` un turno che non è il turno corrente secondo questa regola (usando `device_at` per le azioni in coda). Una persona ha al massimo una timbratura aperta (indice `one_open_entry_per_person`).

**R-21 Il servizio lo apre il team leader.** Se `service_status = 'not_open'`:
- il TL vede il pulsante grande **Apri il servizio**; la sua prima timbratura imposta `service_status = 'open'` e `service_opened_at`;
- gli altri vedono "Servizio non ancora aperto. Lo apre il team leader {nome}. Potrai timbrare subito dopo." e non possono timbrare (`SERVICE_NOT_OPEN`).
- **Entrata dalla coda offline** (default di D-18): offline il telefono non sa se il servizio è aperto. Il server accetta l'entrata se al momento dell'invio il servizio è `open`; se `service_opened_at > device_at`, l'entrata vale da `service_opened_at` (non si lavora prima che il servizio esista) e `corrected = true` con nota nel registro. Se il servizio non è ancora aperto, l'azione resta in coda e si ritenta (non è un errore definitivo) finché il turno è nella finestra R-20.
- **TL senza rete**: il servizio si apre quando l'entrata del TL **arriva al server**, non quando lui preme. Finché il suo telefono non si collega, i colleghi vedono ancora "Servizio non ancora aperto" e non timbrano, anche se il TL è già sul posto. Il riquadro di M-05 lo spiega: "Se il team leader è già arrivato ma è senza rete, il servizio si apre appena il suo telefono si collega." Se il TL resta senza rete, un admin può dare il ruolo a un collega presente (R-13), che apre il servizio timbrando.

**R-22 Zona.** Luogo del turno = override del turno se presente, altrimenti quello del progetto.
```
distance = haversine(posizione, luogo)       // metri, intero
tolerance = min(accuracy, 50)
in_zone = distance <= radius + tolerance
```
Il client calcola per mostrare "In zona, a 12 m" o "Fuori zona, a 480 m". Il server ricalcola e decide. Posizione assente o simulata (`mock_location`) = fuori zona.

**R-23 Fuori zona.** Se il client vede fuori zona, mostra il foglio "Sei fuori dal punto di servizio. Sei a {d} m. Se continui, la timbratura viene segnalata al team leader e registrata nel log. Potrà essere corretta." con **Timbra comunque** e **Annulla**. Vale anche offline: il luogo è in cache. Se si conferma: `out_of_zone = true`, notifica `out_of_zone` al TL. Se chi timbra fuori zona è il TL stesso, la notifica va agli admin e solo un admin può risolverla (R-36).

**R-24 Una timbratura per persona per turno.** Seconda entrata sullo stesso turno: errore `ALREADY_CLOCKED_IN`.

**R-25 Pause.** Pausa e Riprendi alternano. Massimo una pausa aperta. Una pausa sta dentro la timbratura e non si sovrappone ad altre. La fine turno chiude la pausa aperta all'ora di fine; anche la **richiesta** di fine turno (R-30) chiude la pausa aperta all'ora della richiesta.

**R-26 Offline.** Senza rete l'azione va in coda (vedi `12-offline-e-posizione.md`). Ogni azione ha `client_op_id` (uuid generato sul telefono) e `device_at` (ora del telefono quando l'utente ha premuto). All'invio il client manda anche `device_now`; il server calcola `skew = device_now - app_now()`. Se `|skew| > 300 s`: `clock_skew_flag = true`, notifica `clock_skew` agli admin.
L'orario ufficiale è `device_at`, **corretto dello scarto**: `t = device_at - skew`. Limiti, perché un client modificato non possa scegliersi l'orario:
- `device_at ≤ device_now` e `t ≤ app_now()`, altrimenti `FUTURE_TIME`;
- azione non dalla coda (`p_offline = false`): se `|app_now() - t| > 120 s` si usa `app_now()`;
- azione dalla coda più vecchia di `max_offline_age_hours`: accettata, ma `clock_skew_flag = true` e notifica agli admin;
- le azioni di una timbratura sono in ordine: pausa dopo l'entrata, fine pausa dopo l'inizio pausa, richiesta di fine dopo l'ultima pausa. Fuori ordine: `INVALID_STATE`.
Idempotenza: ogni RPC che può arrivare dalla coda (`punch_in`, `start_break`, `end_break`, `request_end`, `send_sos`, `add_expense`) registra `client_op_id` in `client_ops` con la risposta. Stesso `client_op_id` inviato di nuovo: il server restituisce la risposta salvata, senza rifare niente e senza errore.

**R-27 Pagina di apertura.** Se l'utente ha una timbratura aperta (`clock_out_at is null`), all'avvio l'app apre **Timbra** al posto della prima scheda. Su Timbra c'è sempre il pulsante **SOS**.

---

## Fine turno e servizio

**R-30 Fine turno dell'operatore: serve la conferma del TL.**
1. L'operatore preme **Fine turno** → foglio di conferma con ore lavorate e pausa fino a ora → **Conferma fine turno**.
2. `request_end`: `end_requested_at = device_at`. Il turno resta aperto. Notifica `end_requested` al TL.
3. Su Timbra compare "Fine turno richiesta alle {ora}. In attesa che il team leader {nome} la confermi." con **Annulla richiesta**.
4. Il TL, nella scheda Servizio, vede "{nome} chiede di terminare il turno" con **Conferma** e **Non ancora**.
   - **Conferma** → `confirm_end`: `clock_out_at = end_requested_at`, chiude la pausa aperta, `closed_by = 'self'`. Notifica `end_confirmed` all'operatore. Cronologia e registro.
   - **Non ancora** → `deny_end`: `end_requested_at = null`. Notifica `end_denied`: "Il team leader ti chiede di restare in servizio."
5. Dopo la conferma, l'operatore vede il **report del turno** (R-35).

Se il TL non è in servizio (es. è uscito con "Chiudi per tutti" lasciando qualcuno in servizio, R-32), la richiesta va agli admin (stessa notifica). `confirm_end` e `deny_end` sono sempre permessi anche agli admin. Una richiesta in attesa non blocca niente e non passa in automatico agli admin (D-09): finché resta in attesa, il job `job_end_request_reminder` ripete la notifica `end_requested` al TL (se in servizio) e a tutti gli admin ogni `end_request_reminder_minutes` (30). Le richieste in attesa compaiono agli admin anche in Ore (M-27, A-09, stato "Fine richiesta").

**R-31 Fine turno del team leader.** Quando il TL preme Fine turno:
- se ci sono **altri in servizio** su quel turno → foglio "Come concludi il servizio?" con due scelte:
  - **Passa il ruolo di team leader** a uno di loro (select, primo preselezionato) → `transfer_team_leader`: il nuovo TL prende `is_team_leader`, il vecchio esce (`clock_out_at = now`, `closed_by = 'self'`). Notifica `tl_transferred` al nuovo TL e agli admin. Poi report personale. Nella select **non** compare chi ha una richiesta di fine turno in attesa (sta per uscire e nessuno confermerebbe più le richieste degli altri); il server rifiuta con `INVALID_STATE`. Se tutti gli altri hanno chiesto di finire, la scelta non compare e resta solo **Chiudi il servizio per tutti**.
  - **Chiudi il servizio per tutti** → R-32.
- se è **solo lui** in servizio → foglio "Chiudere il servizio? Sei rimasto solo in servizio: il servizio finisce per tutti." → chiude la sua timbratura e il servizio (`service_status = 'closed'`, `report_owner_id` = lui). Poi report del servizio + personale.

La fine turno del TL **non** richiede conferma di nessuno.

**R-32 Chiudi per tutti.** Foglio con l'elenco di chi è in servizio, **tutti spuntati**. Il TL toglie la spunta a chi resta; la sua riga è sempre inclusa e non si toglie (sta finendo il suo turno). **Chiudi turno per N** → `close_service`: per i selezionati `clock_out_at = now`, oppure `end_requested_at` per chi aveva già chiesto di finire (non si pagano ore dopo la richiesta), chiude le pause, `closed_by = 'team_leader'` (`'admin'` se lo fa un admin che non è il TL). `close_service` imposta anche `report_owner_id` = chi chiude: il report del servizio (R-34) è suo anche se qualcuno resta in servizio e il servizio resta `open`. Chi resta chiude dopo da solo, con la conferma di un admin (il TL è uscito, R-30). Registro `service.closed_for` con il numero.

**R-32b Chiusura automatica del servizio.** Quando, per qualsiasi via (`close_service`, `confirm_end`, `request_end` del TL, `transfer_team_leader`, `correct_time_entry`), su un servizio `open` non resta nessuna timbratura aperta, il servizio passa a `closed` nella stessa transazione: `service_closed_at` = ultima uscita, `service_closed_by` = chi ha fatto l'azione e, se `report_owner_id` è ancora vuoto, `report_owner_id` = l'attuale TL del turno. Così un servizio non resta aperto per sempre.

**R-33 Promemoria oltre la fine presunta.** Quando `now ≥ ends_at + 240 min` e ci sono timbrature aperte, il job manda `overtime_reminder` al TL e a chi è ancora in servizio, una sola volta (`end_reminder_sent_at`). In app:
- operatore: riquadro "Il turno doveva finire alle {ora}. Sono passate 4 ore. Hai finito?" con **Termina ora** (apre R-30) e **Sto ancora lavorando** (nasconde per 30 minuti, solo sul telefono);
- TL: riquadro "Servizio oltre la fine presunta di 4 ore. Chiudi il turno per chi ha finito."

**R-34 Report del servizio** (solo per chi chiude il servizio: `shifts.report_owner_id`, R-31, R-32, R-32b; gli admin lo vedono e lo possono completare). Si scrive anche se il servizio è rimasto `open` per chi è ancora in servizio: ore e uscite si aggiornano fino alla chiusura. Mostra:
- durata del servizio: prima entrata → ultima uscita, e totale;
- per ogni persona: entrata → uscita, ore lavorate, pausa;
- ore totali del team;
- spese del servizio (somma delle spese con `shift_id` del turno);
- campo **Note e appunti del team leader** (max 2000 caratteri), salvato in `shifts.tl_report_notes` con `save_service_report`.
Visibile poi nella scheda turno (telefono e desktop) come "Report del servizio".

**R-35 Report personale** (a ogni fine turno, per tutti, TL compreso): ore lavorate, ore di pausa, soldi spesi su quel turno (somma delle proprie spese con quel `shift_id`), elenco delle spese. Si apre anche dopo da Timbra → **Report del turno**.

**R-36 Risolvere un fuori zona** (TL del turno o admin; il fuori zona del TL stesso solo un admin), dalla scheda Servizio:
- **Era sul punto** → `out_of_zone = false`, `oz_resolution = 'confirmed_on_site'`. Non cambia l'orario.
- **Correggi arrivo** → modale con il solo campo "Arrivo reale". Cambia solo `clock_in_at`. Vincoli: non nel futuro, stesso giorno locale dell'entrata originale, prima di `clock_out_at`, di `end_requested_at` e dell'inizio della prima pausa, se presenti; non prima di `starts_at - punch_window_before_minutes`. `out_of_zone = false`, `oz_resolution = 'arrival_corrected'`, `corrected = true`.
Entrambe scrivono nel registro con il vecchio e il nuovo valore.

---

## Correzioni e mese

**R-40 Correzione admin.** Dal pannello Ore (o Ore sul telefono admin): entrata, uscita, flag "La posizione era corretta: togli il flag fuori zona", **motivo obbligatorio** (min 5 caratteri). `corrected = true`; con il flag tolto `oz_resolution = 'admin_corrected'`. Registro `time_entry.corrected` con before/after e motivo.
Vincoli: entrata e uscita non nel futuro; l'uscita si può svuotare solo se era già vuota (una timbratura chiusa non si riapre); nessuna sovrapposizione con altre timbrature della stessa persona; le pause devono restare dentro i nuovi orari, altrimenti `VALIDATION` con l'elenco (l'admin le sistema prima). Se la correzione chiude l'ultima timbratura aperta, vale R-32b.

**R-41 Mese chiuso.** Se il mese della timbratura (`clock_in_at` locale) è chiuso, nessuna RPC può modificarla: errore `MONTH_CLOSED`. Vale anche per TL e fuori zona, e per modifica e rimozione dei turni di quel mese (R-16). Il pulsante Correggi sparisce. Una timbratura che si apre in un mese chiuso (es. dalla coda offline) viene rifiutata con `MONTH_CLOSED` e notificata agli admin. **Unica eccezione**: il job di conservazione (R-95) cancella i dati dei mesi chiusi più vecchi di 18 mesi.

**R-42 Chiudere e riaprire.** Solo admin. Chiudere un mese con timbrature ancora aperte: errore `OPEN_ENTRIES` con l'elenco. Riaprire richiede un motivo (min 5 caratteri). Entrambi nel registro.

---

## Ferie

**R-50 Richiesta.** Date dal/al (al ≥ dal, dal ≥ oggi), nota facoltativa max 300 caratteri. Nessun saldo. Non si sovrappone a un'altra richiesta della stessa persona in attesa o approvata (`VALIDATION`). Notifica `leave_requested` agli admin. L'annullamento (solo `pending`) mette `status = 'cancelled'`, non cancella la riga.

**R-51 Decisione.** Admin approva o rifiuta, solo se `pending` (altrimenti `INVALID_STATE`), mai le proprie (D-17). Notifica `leave_decided` all'operatore. Le ferie approvate compaiono nel calendario e generano l'avviso `leave` (R-11). Approvare ferie su giorni con turni già assegnati è permesso: il pannello mostra "Ha {n} turni in quei giorni" accanto alla richiesta.

**R-52 Annullare ferie già approvate** (D-16: solo tramite il coordinatore). L'operatore non può annullare da solo ferie approvate: lo chiede al coordinatore, e un admin le annulla dal pannello (A-08) con `revoke_leave`. Solo ferie `approved` che non sono ancora finite (`end_date ≥ oggi`), motivo obbligatorio (min 5 caratteri), mai le proprie (D-17). `status = 'cancelled'`, `cancelled_by`, `cancelled_at`, `cancel_reason`. Notifica `leave_revoked` all'operatore con il motivo. Registro `leave.revoked`. L'avviso `leave` (R-11) sui turni di quei giorni sparisce da solo; i turni non cambiano.

---

## Cambio turno

**R-60 Chi e quando.** Solo un assegnato, solo su turni non ancora iniziati (`starts_at > now`, altrimenti `SHIFT_STARTED`) e solo se chi chiede non ha già timbrato su quel turno (la finestra di timbratura apre 2 ore prima dell'inizio). Una sola richiesta in attesa per turno e persona.

**R-61 Candidati.** Tutti i profili attivi con `works_shifts`, non già sul turno, diversi da chi chiede.

**R-62 Blocchi** (il candidato non si può scegliere, motivo mostrato in rosso):
- chi chiede ha sul turno il suo **cane personale** → "Il cane personale segue il proprietario" (blocca tutti i candidati);
- chi chiede ha sul turno un cane del pool e il candidato non è K9 → "Non ha la certificazione K9" (anche se il turno non è segnato "richiede K9": il cane resta sul turno e deve avere un conduttore, come nel mockup);
- manca o è scaduta una certificazione richiesta dal tipo di progetto.

**R-63 Avvisi** (si può scegliere, testo in ambra): sovrapposizione, riposo, ferie, cane non disponibile. Stessi testi di R-11.

**R-64 Applicazione.** Il candidato riceve `swap_requested` e accetta o rifiuta. All'accettazione il server **ricontrolla tutto**: il turno esiste e non è iniziato (se è iniziato: `SHIFT_STARTED`; la richiesta la annulla `job_swap_expiry`), chi chiede è ancora assegnato e non ha timbrato, il candidato è attivo, lavora sui turni e non è già sul turno, e i blocchi di R-62. Se qualcosa non va, `status = 'blocked'` con i motivi, nessun cambio. Altrimenti, in una transazione: l'assegnazione passa al candidato (il cane del pool resta sul turno, il flag TL passa con l'assegnazione), `status = 'accepted'`. Notifiche `swap_applied` al TL del turno, agli admin e a chi aveva chiesto. Cronologia "Cambio concordato: A → B" e registro.

**R-65 Annullamento.** Chi ha chiesto può annullare finché è `pending`.

---

## Spese

**R-70 Nota mensile.** Una nota per persona per mese (`period_month` = primo giorno del mese, mese di `spent_on`). Si crea da sola alla prima spesa del mese. `spent_on` è la data locale (Europe/Rome) di quando l'utente ha salvato la spesa sul telefono (`device_at`), non di quando arriva al server: una spesa del 30 novembre sincronizzata il 1° dicembre resta in novembre. Non può essere nel futuro.

**R-71 Nuova spesa.** Campi: categoria (Carburante, Pasti, Hotel, Taxi, Parcheggio, Cane, Altro), importo > 0 (max 5.000 €), foto dello scontrino **obbligatoria**, "Anticipata per il VIP" (sì/no), nota facoltativa. Il salvataggio è disabilitato senza foto: "Disponibile dopo la foto dello scontrino". Il server lo ricontrolla: `add_expense` senza un file caricato in `receipts` al percorso indicato risponde `RECEIPT_REQUIRED`.

**R-72 Collegamento automatico al turno.** Se l'utente aveva una timbratura aperta (anche in pausa) al momento `device_at`, la spesa prende `shift_id` e `project_id` da quel turno e il campo Progetto è nascosto, con la riga "{progetto} · turno in corso, collegato in automatico". Senza turno attivo si sceglie il progetto tra quelli dei propri turni degli ultimi 31 giorni; il server lo ricontrolla e rifiuta un altro progetto con `VALIDATION`.

**R-73 Modifica.** Le righe si aggiungono ed eliminano solo con la nota in `draft`. Con la nota `sent` o `approved` nessuna modifica: errore `REPORT_LOCKED`.

**R-74 Invio.** Una volta al mese, **solo dall'ultimo giorno del mese** (giorno locale Europe/Rome) in poi (decisione D-15 del 26/11/2026). Prima, il pulsante è disabilitato con il testo "Potrai inviarla dal {ultimo giorno}" e la nota resta in bozza, così le spese di fine mese entrano tutte. Invio anticipato: errore `REPORT_TOO_EARLY`. Foglio di riepilogo (numero spese, totale, di cui da fatturare al VIP) → **Invia al coordinatore**. Nota vuota: errore `REPORT_EMPTY`. `status = 'sent'`, tutte le righe `sent`. All'invio il server genera il **PDF della nota** con tutte le spese, il totale e una pagina per ogni foto (D-68; stessa funzione di R-78, file a parte `{yyyy-mm}/{profile_id}-inviata.pdf`): l'admin lo apre dalla nota in A-10. Nessuna notifica (D-68). Finché la nota è in bozza, righe e scontrini sono già sul server come copia di sicurezza ma li vede solo l'operatore: admin e TL li vedono dall'invio (D-68 S3).
Una spesa dell'ultimo giorno salvata dopo l'invio (es. arrivata dalla coda): `REPORT_LOCKED`, il telefono la tiene in "Non inviate" con il messaggio "La nota di {mese} è già stata inviata. Avvisa il coordinatore." e notifica gli admin, che possono rifiutare la nota per farla correggere.

**R-75 Decisione admin.**
Solo con la nota `sent` (altrimenti `INVALID_STATE`), mai la propria (D-17).
- **Approva**: ogni riga ha una spunta, tutte spuntate di default. Gli id spuntati devono appartenere alla nota (`VALIDATION`). Le non spuntate diventano `rejected`, le altre `approved`. Almeno una spuntata, altrimenti errore `NOTHING_SELECTED` ("Seleziona almeno una spesa oppure rifiuta la nota"). Nota `approved`.
- **Rifiuta la nota**: motivo obbligatorio. Tutte le righe `rejected`, nota `rejected`. L'operatore vede il motivo e **Correggi e reinvia** → nota e righe tornano `draft`.
Nessuna notifica (D-68): l'operatore vede l'esito nella scheda Spese.

**R-76 Totali.** Da rimborsare all'operatore = somma approvate con `vip_advance = false`. Da fatturare al VIP = somma approvate con `vip_advance = true`.

**R-77 Promemoria** (D-68 S1, Andrea 04/12/2026: niente solleciti né notifiche sulle spese). Nella scheda Spese, per ogni nota in bozza con almeno una riga che si può già inviare (R-74), riquadro ambra "Hai {n} spese di {mese} da inviare" con **Invia ora**. Gli admin non sollecitano: le bozze non le vedono.

**R-78 Archivio mensile degli scontrini** (D-04). Quando una nota passa a `approved` (chiuse le approvazioni riga per riga, D-68), il trigger `archive_on_approve` (`04`) chiama la Edge Function `archive-expense-report`, che genera **un PDF per operatore e mese**, una nota per chiamata:
- intestazione (operatore, mese, data di approvazione, chi ha approvato);
- tabella di **tutte** le righe della nota con il loro stato: le rifiutate restano in tabella con "Rifiutata" e non entrano nei totali;
- totali di R-76;
- una pagina per ogni scontrino della nota (approvate e rifiutate, così dopo la cancellazione non si perde nessuna foto), con stato, codice, data, importo, progetto. La foto si incorpora **così com'è salvata** (JPEG, lato lungo 1600 px, qualità 0.7): niente ridimensionamento sul server, perché decodificare e ricomprimere 30 foto supera i 2 s di CPU delle Edge Functions (`02`, Limiti).

Il PDF si salva nel bucket privato `archives`, `archive_path = '{yyyy-mm}/{profile_id}.pdf'` (percorso dentro il bucket, senza il suo nome), e la nota prende `archive_status = 'ready'`; il PDF dell'invio (R-74) si cancella, perché quello finale lo sostituisce (D-68). Se la generazione fallisce o la funzione non parte, la nota approvata resta `archive_status = 'none'` e A-10 mostra "Da generare" con **Genera**, che richiama la stessa funzione (possibile finché le foto ci sono).
- L'admin scarica i PDF da A-10, uno alla volta o tutti quelli del mese in uno ZIP. Lo ZIP lo crea il browser del pannello scaricando i PDF con URL firmati (`client-zip`, senza ricomprimere): nessuna Edge Function, quindi nessun limite di CPU o memoria. Il download segna `archive_downloaded_at` (`mark_archive_downloaded`).
- Il backup notturno (`02`, Rilascio) copia ogni PDF nuovo su R2, cifrato, e segna `archive_backed_up_at`.
- Le foto originali si cancellano **solo** dopo che un admin preme **Ho salvato l'archivio, libera lo spazio** (conferma: "Le foto originali di {n} note di {mese} verranno cancellate. Restano nei PDF che hai salvato e nella copia di backup. Continuare?"), solo per note `approved`, solo se il PDF è stato scaricato **e** copiato dal backup (`archive_downloaded_at` e `archive_backed_up_at` valorizzati, altrimenti `INVALID_STATE`; in A-10 il pulsante dice "In attesa del backup di stanotte"). La funzione cancella i file di `receipts` e poi il PDF da `archives`, segna `receipt_deleted_at` sulle spese e `archive_status = 'purged'`. Registro `expense.archive_purged` con mese, note e numero di file.
- Prima della **prima** cancellazione in produzione, un PDF di prova va approvato dal commercialista (D-23).
- Dopo la cancellazione, nella nota la miniatura è sostituita da "Scontrino archiviato nel PDF di {mese}". Note `rejected` o ancora `sent` non si archiviano.

**R-79 Avviso spazio in esaurimento.** Il job giornaliero `job_storage_usage()` misura lo spazio usato (bucket `receipts` + `archives`, da `storage.objects`; database con `pg_database_size`), lo salva in `storage_usage` e calcola la crescita media degli ultimi 3 mesi (o dei giorni misurati, se sono meno). Se a quel ritmo restano meno di **2 mesi** di autonomia rispetto ai limiti di `settings.storage_limit_mb` (1024) e `settings.db_limit_mb` (500), oppure se c'è già più dell'80% occupato. Con meno di 30 giorni di misure la crescita non è affidabile (una sola settimana piena di scontrini sembrerebbe un ritmo enorme): vale solo la regola dell'80%. Quando la condizione è vera:
- gli admin vedono un **banner** ambra in cima al pannello e alla sezione admin dell'app, a ogni apertura: "Spazio scontrini: circa {n} giorni rimasti. Scarica gli archivi delle note approvate e libera lo spazio." con **Vai agli archivi** (→ A-10, scheda Archivio) e la **X** per chiuderlo. Chiuso, ricompare all'apertura successiva (la chiusura vale per la sessione, salvata in `sessionStorage` / in memoria, non sul server);
- se il problema è il database: "Database quasi pieno: valuta il passaggio a Supabase Pro" (le foto non c'entrano);
- notifica `storage_low` agli admin una volta a settimana finché la condizione resta.

---

## Cani e certificazioni

**R-80 Stato del cane.** operational, training, resting, injured (Operativo, In training, A riposo, Infortunato). Cambiandolo, il pannello mostra "Attenzione: {n} turni con un cane non disponibile" e i turni futuri con quel cane prendono l'avviso `dog_unavailable`.

**R-81 Cane personale.** Al massimo uno per operatore. Un cane con un proprietario ha come unico conduttore il proprietario (D-07): `dog_handlers` di un cane personale contiene solo il proprietario, e nell'editor turno il cane personale compare solo nella riga del suo proprietario. L'avviso `dog_owned_by_other` resta come controllo del server per dati vecchi o inseriti a mano. Se un operatore perde il flag K9, il suo cane personale perde il proprietario e diventa del pool (chiedere conferma nel pannello: "Max diventerà un cane del pool. Continuare?").

**R-82 Scadenze.** Job giornaliero alle 08:00: per ogni certificazione con scadenza tra 30, 7 e 0 giorni, notifica `cert_expiring` all'operatore. Gli admin ricevono invece **un solo riepilogo settimanale** (`cert_expiring_summary`, priorità normale, senza suono) con tutte le certificazioni che scadono nei prossimi `cert_expiry_warning_days` giorni (30), alle 08:00 del giorno scelto in A-13 (`settings.cert_summary_weekday`, 1 = lunedì … 7 = domenica, default lunedì); nessuna scadenza vicina, nessun riepilogo (D-59, deciso da Andrea il 04/12/2026). Le certificazioni senza scadenza (K9) non si controllano.

---

## SOS

**R-85 SOS.** Pulsante su Timbra e in Altro. Si attiva **tenendo premuto 2 secondi** (anello che si riempie, vibrazione a inizio e fine). Prende la posizione con la massima precisione disponibile entro 5 secondi; se non arriva, manda comunque senza posizione. `send_sos` crea `sos_events` e notifica `sos` (priorità alta, suono di allarme) a **tutti gli operatori in servizio** (con una timbratura aperta, di qualsiasi team), al TL del turno corrente e a tutti gli admin, mai a chi lo manda. Se chi lo manda è fuori turno (nessun turno corrente), gli operatori fuori servizio lo ricevono come notifica normale (`sos_low`); quelli in servizio sempre come allarme. Chi l'ha ricevuto e a che livello resta in `sos_alerts` (D-69 S-1, Andrea 04/12/2026). Offline: va in coda e mostra "SOS in coda: chiama il 112 se è un'emergenza". Un SOS che arriva dalla coda oltre `sos_stale_minutes` dopo la pressione si manda lo stesso, segnato `delayed` e con il testo "SOS inviato alle {ora}, arrivato in ritardo".
Chi riceve l'SOS tocca la notifica e apre **M-22b** (`08`): chi l'ha mandato, quando, turno, posizione con la sua precisione, **Apri in Mappe**, **Chiama**, **Accetta** / **Rifiuta**. **Chiudi l'SOS** → `resolve_sos` (D-69 S-6): lo chiude chi l'ha mandato; admin e TL del turno lo possono chiudere al suo posto solo con un motivo (obbligatorio) e una seconda conferma. Registra `resolved_by`, `resolved_at`, il motivo, registro `sos.resolved`; notifica `sos_resolved` a chi l'ha mandato (se non l'ha chiuso lui) e agli altri che l'avevano ricevuto. A SOS chiuso il **report** (cosa è successo, chi l'ha gestito) lo scrive chi l'ha accettato per primo; un admin lo può completare (`report_sos`).
**Posizione dal vivo** (D-69 S-8): finché il suo SOS è aperto e l'app è aperta (sull'APK anche in secondo piano: il servizio SOS resta acceso, anche fuori turno, con il tipo `location` e la notifica "Il tuo SOS è attivo." / "Chi ti aiuta vede dove sei."; senza permesso di posizione solo con l'app aperta), il telefono di chi l'ha mandato aggiorna la posizione con `update_sos_position` quando si sposta di almeno 10 m, e comunque ogni 30 s, mai più di una volta ogni 10 s. Si tiene solo l'ultima posizione (niente storico del percorso); senza rete gli aggiornamenti si perdono (non vanno in coda). A SOS chiuso non si aggiorna più.
**Diretta audio/video** (D-69 S-9, D-75): finché il suo SOS è aperto e l'app è davanti, l'APK di chi l'ha mandato manda microfono e telecamera posteriore (360p, 15 fotogrammi al secondo, al massimo circa 380 kbit/s) al Cloudflare Realtime SFU; in secondo piano o con l'app chiusa la diretta si ferma e riparte quando l'app torna davanti. Dalla PWA (iPhone) la diretta non parte (D-71). Chi vede l'SOS (admin, TL del turno, chi l'ha ricevuto), tranne chi l'ha mandato, la guarda e l'ascolta in M-22b con **Guarda e ascolta**, anche dalla PWA. Niente si registra: né sul telefono, né sull'SFU, né sul server. Le chiamate all'SFU le fa la Edge Function `sos-live` (il token di Cloudflare non arriva ai telefoni); alla chiusura dell'SOS la diretta finisce per tutti.
L'allarme che ignora il silenzioso richiede su iOS l'entitlement *Critical Alerts*, che Apple concede su richiesta (vedi D-20); senza, la notifica è *time-sensitive* con suono. Su Android serve un canale di notifica dedicato con priorità massima.

---

## Registro e cronologia

**R-90 Cronologia del turno.** È la RPC `shift_history(p_shift_id)` (`07`; non una vista, perché deve controllare `can_see_shift` e togliere `before`/`after`) = righe di `audit_log` con `entity = 'shifts'` e `entity_id` uguale al turno, o con `after->>'shift_id'` uguale al turno, in ordine di tempo decrescente. Testi mostrati (la stessa tabella dà i testi del Registro, R-91):

| `action` | Testo |
|---|---|
| `shift.created` | Turno creato da {attore} |
| `shift.tl_changed` | Team leader cambiato da {a} a {b} ({attore}) |
| `shift.updated` | Orari modificati: {prima} → {dopo} / Aggiunto {nome} / Rimosso {nome} |
| `shift.forced` | Salvato forzando {n} avvisi ({attore}) |
| `shift.deleted` | Turno rimosso ({attore}) |
| `service.opened` | Servizio aperto da {attore} |
| `service.closed_for` | Turno chiuso per {n} operatori da {attore} |
| `service.closed` | Servizio chiuso da {attore} |
| `service.report_saved` | Report del servizio salvato da {attore} |
| `tl.transferred` | Ruolo di team leader trasferito da {a} a {b} |
| `end.requested` | {nome} ha chiesto di terminare il turno |
| `end.confirmed` | {attore} ha confermato la fine turno di {nome} |
| `end.denied` | {attore} ha chiesto a {nome} di restare in servizio |
| `end.cancelled` | {nome} ha annullato la richiesta di fine turno |
| `punch.in` | Entrata di {nome} alle {ora} (fuori zona / dalla coda / orario anomalo, se serve) |
| `punch.rejected` | Timbratura di {nome} non accettata: {motivo} |
| `oz.confirmed` | Fuori zona confermato per {nome}: era sul punto |
| `oz.arrival_corrected` | Arrivo di {nome} corretto alle {ora} da {attore} |
| `time_entry.corrected` | Correzione di {nome} ({progetto}): {motivo}. Fatta da {attore} |
| `swap.requested` / `swap.declined` / `swap.blocked` / `swap.cancelled` | Cambio chiesto da {a} a {b} / rifiutato / non possibile: {motivi} / annullato |
| `swap.applied` | Cambio concordato: {a} → {b} |
| `month.closed` / `month.reopened` | {mese} chiuso / riaperto da {attore} ({motivo}) |
| `leave.requested` / `leave.cancelled` | {nome} ha chiesto / annullato le ferie {dal} - {al} |
| `leave.decided` | Ferie {approvate/rifiutate} a {nome} |
| `leave.revoked` | Ferie {dal} - {al} di {nome} annullate da {attore}: {motivo} |
| `expense_report.decided` | Nota spese di {nome} {approvata/rifiutata}: {motivo} |
| `expense_report.sent` / `expense_report.reopened` | Nota spese di {nome} inviata / riaperta per correzione |
| `expense.nudge` | Sollecito nota spese a {nome} / a {n} operatori |
| `expense.archive_purged` | Scontrini di {mese} cancellati dopo l'archivio ({n} note, {m} file) da {attore} |
| `hours.exported` | Ore di {mese} esportate da {attore} ({formato}) |
| `retention.purged` | Dati di {mese} cancellati dopo 18 mesi: {n} timbrature, {m} messaggi, {k} SOS |
| `dog.status` | {cane}: {prima} → {dopo} |
| `sos.sent` / `sos.resolved` | SOS di {nome} / gestito da {attore} |
| `user.created` / `user.deactivated` / `user.reactivated` | Utente {nome} creato / disattivato / riattivato da {attore} |
| `user.mfa_reset` | Autenticazione a due fattori di {nome} azzerata da {attore} |
| `master.updated` | {tabella} di {nome}: {campi} modificati da {attore} |
| `settings.updated` | Parametro {chiave}: {prima} → {dopo} ({attore}) |

Le azioni in cui l'attore decide su sé stesso (D-17) hanno in `after` il campo `"self_decision": true` e nel Registro un chip "Su sé stesso".

**R-91 Registro.** Pagina Registro nel pannello: tutte le righe di `audit_log`, filtrabili per azione, persona e periodo. Sola lettura. La cronologia del turno per chi non è admin passa dalla RPC `shift_history` (solo testo, niente `before`/`after`).

---

## Conservazione dei dati

**R-95** Job mensile (`job_retention`), sui dati più vecchi di `retention_months` (18), mese per mese:
- **cancella** timbrature, pause e loro coordinate, SOS e messaggi di chat (D-21, deciso da Andrea il 26/11/2026);
- timbrature e pause di un mese si cancellano **solo se quel mese è chiuso (R-42) ed esportato**: `export-hours`, quando esporta un mese intero, scrive `hours.exported` nel registro con il mese, e vale solo un export fatto dopo l'ultima riapertura del mese. Se manca, il job non cancella le ore di quel mese e manda `retention_blocked` agli admin ("Le ore di {mese} non sono state esportate. Esportale da Ore e report: dopo la cancellazione automatica non si recuperano"), una volta al mese finché non si risolve. SOS e chat si cancellano comunque;
- scrive `retention.purged` nel registro con il mese e il numero di righe cancellate. È l'unica eccezione a R-41;
- **non cancella** spese e note spese (D-04); gli scontrini li libera solo R-78, con la conferma di un admin;
- non tocca `audit_log`, che per questo non contiene coordinate.
