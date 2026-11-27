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

**R-11 Elenco degli avvisi.** Per ogni assegnazione (operatore `op`, cane `dog`) di un turno con intervallo `[s, e)`, escluso il turno stesso:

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

**R-13 Team leader.** Ogni turno con almeno un operatore ha esattamente un TL. Se al salvataggio nessuno è TL, diventa TL il primo dell'elenco.

**R-14 Turno aperto.** `is_open_ended = true`: `ends_at` è la fine presunta. Serve per gli avvisi e per il promemoria R-33. Nell'interfaccia si scrive `07:30 → aperto`.

**R-15 Tipo di turno.** Se il tipo di progetto ha `is_operational = false` (training), il turno ha `kind = 'training'`. Conta come ore, ma è marcato "Training, non operativo".

**R-16 Modifiche e rimozione.** Ogni modifica scrive nella cronologia del turno (vedi R-90): aggiunti, rimossi, orari cambiati. La rimozione è un soft delete (`deleted_at`) e notifica gli operatori assegnati. Un turno con timbrature non si può rimuovere: errore `SHIFT_HAS_ENTRIES`.

**R-17 Notifiche di pianificazione.** Alla creazione, notifica `shift_assigned` agli assegnati. Alla modifica di orario o assegnazioni, `shift_changed` agli assegnati prima e dopo.

---

## Timbratura

**R-20 Finestra di timbratura.** Il "turno corrente" di una persona è il turno a cui è assegnata con `starts_at - 120 min ≤ now ≤ ends_at + 360 min`, il più vicino per inizio. Fuori finestra la scheda Timbra mostra "Nessun turno adesso" e il prossimo turno.

**R-21 Il servizio lo apre il team leader.** Se `service_status = 'not_open'`:
- il TL vede il pulsante grande **Apri il servizio**; la sua prima timbratura imposta `service_status = 'open'` e `service_opened_at`;
- gli altri vedono "Servizio non ancora aperto. Lo apre il team leader {nome}. Potrai timbrare subito dopo." e non possono timbrare (`SERVICE_NOT_OPEN`).

**R-22 Zona.** Luogo del turno = override del turno se presente, altrimenti quello del progetto.
```
distance = haversine(posizione, luogo)       // metri, intero
tolerance = min(accuracy, 50)
in_zone = distance <= radius + tolerance
```
Il client calcola per mostrare "In zona, a 12 m" o "Fuori zona, a 480 m". Il server ricalcola e decide.

**R-23 Fuori zona.** Se il client vede fuori zona, mostra il foglio "Sei fuori dal punto di servizio. Sei a {d} m. Se continui, la timbratura viene segnalata al team leader e registrata nel log. Potrà essere corretta." con **Timbra comunque** e **Annulla**. Vale anche offline: il luogo è in cache. Se si conferma: `out_of_zone = true`, notifica `out_of_zone` al TL.

**R-24 Una timbratura per persona per turno.** Seconda entrata sullo stesso turno: errore `ALREADY_CLOCKED_IN`.

**R-25 Pause.** Pausa e Riprendi alternano. Massimo una pausa aperta. La fine turno chiude la pausa aperta all'ora di fine.

**R-26 Offline.** Senza rete l'azione va in coda (vedi `12-offline-e-posizione.md`). Ogni azione ha `client_op_id` (uuid generato sul telefono) e `device_at` (ora del telefono quando l'utente ha premuto). Il server usa `device_at` come orario. All'invio il client manda anche `device_now`; il server calcola `skew = device_now - now()`. Se `|skew| > 300 s`: `clock_skew_flag = true`, notifica `clock_skew` agli admin. Stesso `client_op_id` inviato due volte: il server restituisce il risultato della prima volta, senza duplicare.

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

Se il TL non è in servizio (caso raro, es. trasferimento in corso), la richiesta va agli admin (stessa notifica, `confirm_end` permesso anche agli admin).

**R-31 Fine turno del team leader.** Quando il TL preme Fine turno:
- se ci sono **altri in servizio** su quel turno → foglio "Come concludi il servizio?" con due scelte:
  - **Passa il ruolo di team leader** a uno di loro (select, primo preselezionato) → `transfer_team_leader`: il nuovo TL prende `is_team_leader`, il vecchio esce (`clock_out_at = now`, `closed_by = 'self'`). Notifica `tl_transferred` al nuovo TL e agli admin. Poi report personale.
  - **Chiudi il servizio per tutti** → R-32.
- se è **solo lui** in servizio → foglio "Chiudere il servizio? Sei rimasto solo in servizio: il servizio finisce per tutti." → chiude la sua timbratura e il servizio (`service_status = 'closed'`). Poi report del servizio + personale.

La fine turno del TL **non** richiede conferma di nessuno.

**R-32 Chiudi per tutti.** Foglio con l'elenco di chi è in servizio, **tutti spuntati**. Il TL toglie la spunta a chi resta. **Chiudi turno per N** → `close_service`: per i selezionati `clock_out_at = now`, chiude le pause, `closed_by = 'team_leader'`. Se non resta nessuno: `service_status = 'closed'`, `service_closed_at = now`. Chi resta chiude dopo da solo (con la conferma del TL o di un admin). Registro `service.closed_for` con il numero.

**R-33 Promemoria oltre la fine presunta.** Quando `now ≥ ends_at + 240 min` e ci sono timbrature aperte, il job manda `overtime_reminder` al TL e a chi è ancora in servizio, una sola volta (`end_reminder_sent_at`). In app:
- operatore: riquadro "Il turno doveva finire alle {ora}. Sono passate 4 ore. Hai finito?" con **Termina ora** (apre R-30) e **Sto ancora lavorando** (nasconde per 30 minuti, solo sul telefono);
- TL: riquadro "Servizio oltre la fine presunta di 4 ore. Chiudi il turno per chi ha finito."

**R-34 Report del servizio** (solo per il TL che chiude). Mostra:
- durata del servizio: prima entrata → ultima uscita, e totale;
- per ogni persona: entrata → uscita, ore lavorate, pausa;
- ore totali del team;
- spese del servizio (somma delle spese con `shift_id` del turno);
- campo **Note e appunti del team leader** (max 2000 caratteri), salvato in `shifts.tl_report_notes` con `save_service_report`.
Visibile poi nella scheda turno (telefono e desktop) come "Report del servizio".

**R-35 Report personale** (a ogni fine turno, per tutti, TL compreso): ore lavorate, ore di pausa, soldi spesi su quel turno (somma delle proprie spese con quel `shift_id`), elenco delle spese. Si apre anche dopo da Timbra → **Report del turno**.

**R-36 Risolvere un fuori zona** (TL del turno o admin), dalla scheda Servizio:
- **Era sul punto** → `out_of_zone = false`, `oz_resolution = 'confirmed_on_site'`. Non cambia l'orario.
- **Correggi arrivo** → modale con il solo campo "Arrivo reale". Cambia solo `clock_in_at`. Vincoli: non nel futuro, stesso giorno locale dell'entrata originale, prima di `clock_out_at` se presente. `out_of_zone = false`, `oz_resolution = 'arrival_corrected'`, `corrected = true`.
Entrambe scrivono nel registro con il vecchio e il nuovo valore.

---

## Correzioni e mese

**R-40 Correzione admin.** Dal pannello Ore (o Ore sul telefono admin): entrata, uscita, flag "La posizione era corretta: togli il flag fuori zona", **motivo obbligatorio**. `corrected = true`. Registro `time_entry.corrected` con before/after e motivo.

**R-41 Mese chiuso.** Se il mese della timbratura (`clock_in_at` locale) è chiuso, nessuna RPC può modificarla: errore `MONTH_CLOSED`. Vale anche per TL e fuori zona. Il pulsante Correggi sparisce.

**R-42 Chiudere e riaprire.** Solo admin. Chiudere un mese con timbrature ancora aperte: errore `OPEN_ENTRIES` con l'elenco. Riaprire richiede un motivo (min 5 caratteri). Entrambi nel registro.

---

## Ferie

**R-50 Richiesta.** Date dal/al (al ≥ dal, dal ≥ oggi), nota facoltativa max 300 caratteri. Nessun saldo. Notifica `leave_requested` agli admin.

**R-51 Decisione.** Admin approva o rifiuta. Notifica `leave_decided` all'operatore. Le ferie approvate compaiono nel calendario e generano l'avviso `leave` (R-11). Approvare ferie su giorni con turni già assegnati è permesso: il pannello mostra "Ha {n} turni in quei giorni" accanto alla richiesta.

---

## Cambio turno

**R-60 Chi e quando.** Solo un assegnato, solo su turni non ancora iniziati (`starts_at > now`). Una sola richiesta in attesa per turno e persona.

**R-61 Candidati.** Tutti i profili attivi con `works_shifts`, non già sul turno, diversi da chi chiede.

**R-62 Blocchi** (il candidato non si può scegliere, motivo mostrato in rosso):
- chi chiede ha sul turno il suo **cane personale** → "Il cane personale segue il proprietario" (blocca tutti i candidati);
- il turno richiede K9 e chi chiede ha un cane del pool, e il candidato non è K9 → "Non ha la certificazione K9";
- manca o è scaduta una certificazione richiesta dal tipo di progetto.

**R-63 Avvisi** (si può scegliere, testo in ambra): sovrapposizione, riposo, ferie, cane non disponibile. Stessi testi di R-11.

**R-64 Applicazione.** Il candidato riceve `swap_requested` e accetta o rifiuta. All'accettazione il server **ricontrolla i blocchi**: se nel frattempo è cambiato qualcosa, `status = 'blocked'` con i motivi, nessun cambio. Altrimenti, in una transazione: l'assegnazione passa al candidato (il cane del pool resta sul turno, il flag TL passa con l'assegnazione), `status = 'accepted'`. Notifiche `swap_applied` al TL del turno, agli admin e a chi aveva chiesto. Cronologia "Cambio concordato: A → B" e registro.

**R-65 Annullamento.** Chi ha chiesto può annullare finché è `pending`.

---

## Spese

**R-70 Nota mensile.** Una nota per persona per mese (`period_month` = primo giorno del mese, mese di `spent_on`). Si crea da sola alla prima spesa del mese.

**R-71 Nuova spesa.** Campi: categoria (Carburante, Pasti, Hotel, Taxi, Parcheggio, Cane, Altro), importo > 0 (max 5.000 €), foto dello scontrino **obbligatoria**, "Anticipata per il VIP" (sì/no), nota facoltativa. Il salvataggio è disabilitato senza foto: "Disponibile dopo la foto dello scontrino".

**R-72 Collegamento automatico al turno.** Se l'utente ha una timbratura aperta (anche in pausa), la spesa prende `shift_id` e `project_id` da quel turno e il campo Progetto è nascosto, con la riga "{progetto} · turno in corso, collegato in automatico". Senza turno attivo si sceglie il progetto tra quelli dei propri turni degli ultimi 31 giorni.

**R-73 Modifica.** Le righe si aggiungono ed eliminano solo con la nota in `draft`. Con la nota `sent` o `approved` nessuna modifica: errore `REPORT_LOCKED`.

**R-74 Invio.** Una volta al mese, foglio di riepilogo (numero spese, totale, di cui da fatturare al VIP) → **Invia al coordinatore**. Nota vuota: errore `REPORT_EMPTY`. `status = 'sent'`, tutte le righe `sent`. Notifica `expense_report_sent` agli admin.

**R-75 Decisione admin.**
- **Approva**: ogni riga ha una spunta, tutte spuntate di default. Le non spuntate diventano `rejected`, le altre `approved`. Almeno una spuntata, altrimenti errore `NOTHING_SELECTED` ("Seleziona almeno una spesa oppure rifiuta la nota"). Nota `approved`.
- **Rifiuta la nota**: motivo obbligatorio. Tutte le righe `rejected`, nota `rejected`. L'operatore vede il motivo e **Correggi e reinvia** → nota e righe tornano `draft`.
Notifica `expense_report_decided`.

**R-76 Totali.** Da rimborsare all'operatore = somma approvate con `vip_advance = false`. Da fatturare al VIP = somma approvate con `vip_advance = true`.

**R-77 Solleciti.**
- Manuale: admin preme **Sollecita invio** (una persona) o **Sollecita chi non ha inviato** (tutte le note `draft` con almeno una riga del mese). Notifica `expense_nudge`: "{admin} ti chiede di inviare la nota spese di {mese}." `last_nudged_at = now`.
- Automatico: nei giorni 1, 2 e 3 del mese successivo, alle 09:00, a chi ha la nota del mese precedente in `draft` con almeno una riga.
- Nella scheda Spese dell'operatore il sollecito compare come riquadro "Sollecito" con **Invia ora**.

---

## Cani e certificazioni

**R-80 Stato del cane.** operational, training, resting, injured (Operativo, In training, A riposo, Infortunato). Cambiandolo, il pannello mostra "Attenzione: {n} turni con un cane non disponibile" e i turni futuri con quel cane prendono l'avviso `dog_unavailable`.

**R-81 Cane personale.** Al massimo uno per operatore. Se un operatore perde il flag K9, il suo cane personale perde il proprietario e diventa del pool (chiedere conferma nel pannello: "Max diventerà un cane del pool. Continuare?").

**R-82 Scadenze.** Job giornaliero alle 08:00: per ogni certificazione con scadenza tra 30, 7 e 0 giorni, notifica `cert_expiring` all'operatore e agli admin. Le certificazioni senza scadenza (K9) non si controllano.

---

## SOS

**R-85 SOS.** Pulsante su Timbra e in Altro. Si attiva **tenendo premuto 2 secondi** (anello che si riempie, vibrazione a inizio e fine). Prende la posizione con la massima precisione disponibile entro 5 secondi; se non arriva, manda comunque senza posizione. `send_sos` crea `sos_events` e notifica `sos` (priorità alta, suono di allarme) al TL del turno corrente e a tutti gli admin. Offline: va in coda e mostra "SOS in coda: chiama il 112 se è un'emergenza".

---

## Registro e cronologia

**R-90 Cronologia del turno.** È la vista `shift_history` = righe di `audit_log` con `entity = 'shifts'` o con `after->>'shift_id'` uguale al turno, in ordine di tempo decrescente. Testi mostrati:

| `action` | Testo |
|---|---|
| `shift.created` | Turno creato da {attore} |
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
| `oz.confirmed` | Fuori zona confermato per {nome}: era sul punto |
| `oz.arrival_corrected` | Arrivo di {nome} corretto alle {ora} da {attore} |
| `time_entry.corrected` | Correzione di {nome} ({progetto}): {motivo}. Fatta da {attore} |
| `swap.applied` | Cambio concordato: {a} → {b} |
| `month.closed` / `month.reopened` | {mese} chiuso / riaperto da {attore} ({motivo}) |
| `leave.decided` | Ferie {approvate/rifiutate} a {nome} |
| `expense_report.decided` | Nota spese di {nome} {approvata/rifiutata}: {motivo} |
| `expense.nudge` | Sollecito nota spese a {nome} / a {n} operatori |
| `dog.status` | {cane}: {prima} → {dopo} |

**R-91 Registro.** Pagina Registro nel pannello: tutte le righe di `audit_log`, filtrabili per azione, persona e periodo. Sola lettura.

---

## Conservazione dei dati

**R-95** Job mensile: cancella timbrature, pause, posizioni, SOS e messaggi di chat più vecchi di `retention_months` (18). **Non** cancella spese, scontrini e note spese finché la decisione in `16-decisioni-aperte.md` (obblighi fiscali) non è chiusa.
