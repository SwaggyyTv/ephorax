# 13 · Test e criteri di accettazione

Un ticket è finito solo quando i suoi casi qui sotto passano. Formato: **Dato / Quando / Allora**. I codici `TC-xx` vanno nel nome del test.

Dati di partenza: `supabase/seed.sql` (vedi `04-modello-dati.md`), "adesso" = giovedì 26 novembre 2026, 07:26 Europe/Rome. Nei test SQL fissare l'ora con una funzione `app_now()` che di default restituisce `now()` e nei test legge `current_setting('app.now')`. **Tutte le RPC usano `app_now()`, mai `now()` direttamente.**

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
| TC-23 | s3 servizio non aperto, Davide non TL | `punch_in` | `SERVICE_NOT_OPEN` |
| TC-24 | Giulia TL | `punch_in` su s3 | `service_status = 'open'`, notifica `service_opened` agli altri |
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
| TC-44 | Davide con timbratura aperta | `add_expense` con `p_project_id` di un altro progetto | spesa collegata al turno attivo e al suo progetto |
| TC-45 | nota inviata | `add_expense` | `REPORT_LOCKED` |
| TC-46 | nota con 3 righe, approvate 2 | `decide_expense_report` | 2 `approved`, 1 `rejected`, nota `approved` |
| TC-47 | rifiuto senza motivo | `decide_expense_report(false)` | `REASON_REQUIRED` |
| TC-48 | admin | `nudge_expense_report(p_all)` | notifiche solo a chi ha bozza con righe |
| TC-49 | utente disattivato | qualsiasi RPC | `NOT_AUTHENTICATED` |
| TC-50 | job alle 23:31 di giovedì, s3 fine presunta 19:30 | `cron-overtime` | `overtime_reminder` a Giulia e a chi è in servizio, una sola volta |

## End-to-end mobile (Maestro, `apps/mobile/e2e`)

| ID | Flusso |
|---|---|
| TC-60 | Login come Davide → con timbratura aperta l'app apre Timbra |
| TC-61 | Timbra in zona → timer parte → Pausa → Riprendi → Fine turno → "Fine turno richiesta" |
| TC-62 | Modalità aereo → Inizia turno → "In coda: 1" → rete → coda vuota, timbratura sul server |
| TC-63 | Posizione finta lontana → foglio fuori zona → Timbra comunque → riquadro ambra |
| TC-64 | Giulia: Servizio → Era sul punto → card sparisce, badge diminuisce |
| TC-65 | Giulia: Termina servizio → Chiudi per tutti → togli Luca → Chiudi turno per 2 → report → note → Salva |
| TC-66 | Nuova spesa senza foto → pulsante disabilitato; con foto → riga nella nota |
| TC-67 | Invia nota → righe non eliminabili |
| TC-68 | Chiedi cambio K9 → candidati bloccati in rosso, idonei in verde |
| TC-69 | SOS rilasciato a 1 s → niente; tenuto 2 s → foglio "SOS inviato" |
| TC-70 | Admin sezione operatore (Altro → Sezione) → schede da operatore |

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

## Prima del rilascio (manuale)
- iPhone SE, iPhone con notch, iPhone con Dynamic Island, Android con foro e con tasti: nessun contenuto sotto notch, isola o barre.
- Tema scuro su tutte le schermate.
- Testo di sistema al massimo: nessun testo tagliato su Timbra, Servizio, Nuova spesa.
- VoiceOver e TalkBack: Timbra completa usabile.
- Pannello su Chrome, Edge, Safari a 1280 e 1920 px.
