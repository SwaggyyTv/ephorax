# 07 · API (funzioni RPC ed Edge Functions)

Tutte le RPC sono funzioni Postgres in `supabase/migrations/0003_rpc.sql`:

```sql
create function nome(p_... ) returns jsonb
language plpgsql security definer set search_path = public as $$ ... $$;
revoke all on function nome from public, anon;
grant execute on function nome to authenticated;
```

Attenzione: in Supabase le nuove funzioni in `public` ricevono `execute` per `anon` dai privilegi di default. `revoke ... from public` **non** basta: va revocato esplicitamente `anon`. Meglio ancora, all'inizio di `0003_rpc.sql`:
```sql
alter default privileges in schema public revoke execute on functions from public, anon;
```
Le funzioni interne (`fn_conflicts`, `fn_work_minutes`, trigger, `app_now`) non hanno `grant` ad `authenticated`: le chiamano solo le RPC.

Chiamata dal client: `supabase.rpc('nome', { p_x: ... })`. Ogni input ha uno schema zod in `packages/shared/src/schemas/<nome>.ts` con lo **stesso nome dei parametri**.

## Regole comuni a tutte le RPC

1. Prima riga: `perform assert_active_user();` (utente loggato, `profiles.active = true`, altrimenti `NOT_AUTHENTICATED`).
2. Controllo permessi secondo `03-ruoli-e-permessi.md`, altrimenti `FORBIDDEN`. Le RPC admin usano `is_admin()`, che richiede MFA (`aal2`).
3. Lock della riga principale con `select ... for update` prima di cambiarla, poi controllo dello stato secondo `06-stati-e-flussi.md` (`INVALID_STATE`).
3b. RPC chiamabili dalla coda (`punch_in`, `start_break`, `end_break`, `request_end`, `send_sos`, `add_expense`): prima di tutto cercano `p_client_op_id` in `client_ops`; se c'è restituiscono la risposta salvata. Alla fine la salvano. Gli orari seguono R-26.
4. Se tocca una timbratura: controllo mese chiuso (R-41), altrimenti `MONTH_CLOSED`.
5. Scrive in `audit_log` e `notifications` **nella stessa transazione**.
6. Restituisce `jsonb_build_object('ok', true, 'data', ...)`.
7. L'ora corrente si legge sempre con `app_now()`, mai con `now()` (serve ai test, vedi `13-test-e-accettazione.md`). `app_now()` legge `app.now` **solo** se il database ha `app.test_mode = 'on'` (impostato nel DB di test e in CI, mai in staging e produzione): altrimenti chiunque riesca a impostare una variabile di sessione potrebbe spostare l'orologio delle timbrature.
8. Errori: `raise exception using errcode = 'P0001', message = '<CODICE>', detail = '<json con dettagli>'`. Il client legge `error.message` e mostra il testo da i18n `errors.<CODICE>`.
8b. **Rifiuti dalla coda offline.** Un `raise` annulla tutta la transazione, compresi registro e notifiche: così nessuno saprebbe che una timbratura in coda è stata rifiutata. Per questo le RPC della regola 3b, quando arrivano dalla coda (`p_offline = true`) e il rifiuto è definitivo (tutti i codici tranne `SERVICE_NOT_OPEN`, che si ritenta, R-21), **non** sollevano l'errore: scrivono `punch.rejected` nel registro, mandano `punch_rejected` al TL del turno e agli admin (per `add_expense` rifiutata con `REPORT_LOCKED`: `expense_late` agli admin, R-74), salvano la risposta in `client_ops` e restituiscono `{ ok: false, error: '<CODICE>', detail }`. Il client tratta `ok: false` come un errore di business (`12`, regola 5). Online (`p_offline = false`) si solleva l'errore come sempre: chi ha premuto lo vede subito.

## Codici di errore

| Codice | Testo per l'utente (it) |
|---|---|
| `NOT_AUTHENTICATED` | Sessione scaduta. Accedi di nuovo. |
| `FORBIDDEN` | Non hai i permessi per questa azione. |
| `NOT_FOUND` | Elemento non trovato o rimosso. |
| `INVALID_STATE` | Questa azione non è più possibile. Aggiorna la pagina. |
| `VALIDATION` | Controlla i campi evidenziati. (detail: `{ field: messaggio }`) |
| `CONFLICTS` | Ci sono avvisi. Puoi salvare comunque. (detail: elenco avvisi) |
| `SERVICE_NOT_OPEN` | Il servizio non è ancora aperto. Lo apre il team leader. |
| `NO_CURRENT_SHIFT` | Nessun turno da timbrare adesso. |
| `ALREADY_CLOCKED_IN` | Hai già timbrato l'entrata su questo turno. |
| `MONTH_CLOSED` | Il mese è chiuso: le ore non si modificano. |
| `OPEN_ENTRIES` | Ci sono ancora timbrature aperte nel mese. |
| `SHIFT_HAS_ENTRIES` | Il turno ha già timbrature e non si può rimuovere. |
| `SHIFT_STARTED` | Il turno è già iniziato. |
| `REPORT_LOCKED` | La nota è già stata inviata. |
| `REPORT_EMPTY` | La nota è vuota. |
| `NOTHING_SELECTED` | Seleziona almeno una spesa oppure rifiuta la nota. |
| `RECEIPT_REQUIRED` | Lo scontrino è obbligatorio. |
| `SWAP_BLOCKED` | Il cambio non è possibile. (detail: motivi) |
| `REASON_REQUIRED` | Scrivi il motivo. |
| `ALIAS_TAKEN` | Questo nome in codice è già usato. |
| `FUTURE_TIME` | L'orario non può essere nel futuro. |
| `STALE` | Il turno è stato modificato da un altro. Ricarica. |
| `ASSIGNMENT_HAS_ENTRY` | Questa persona ha già timbrato sul turno: non si può togliere. |
| `REPORT_TOO_EARLY` | Potrai inviare la nota dall'ultimo giorno del mese. |
| `SELF_DECISION` | Non puoi decidere su te stesso: serve un altro admin. |
| `LAST_ADMIN` | Deve restare almeno un admin attivo, e nessuno può togliersi da solo il ruolo o l'accesso. |

---

## Timbratura

### `punch_in`
| Parametro | Tipo | Note |
|---|---|---|
| `p_client_op_id` | uuid | idempotenza |
| `p_shift_id` | uuid | turno corrente secondo R-20 |
| `p_device_at` | timestamptz | ora del telefono alla pressione |
| `p_device_now` | timestamptz | ora del telefono all'invio |
| `p_lat`, `p_lng`, `p_accuracy_m` | double, nullable | null se il permesso di posizione è negato |
| `p_confirm_out_of_zone` | boolean | true se l'utente ha confermato il foglio fuori zona (o ha visto "Posizione non disponibile") |
| `p_mocked` | boolean | true se Android segnala posizione simulata |
| `p_offline` | boolean | true se arriva dalla coda |

Controlli in ordine: chi chiama è assegnato al turno, il turno non è rimosso, `works_shifts`; il turno è il turno corrente (R-20) all'ora `t` di R-26, altrimenti `NO_CURRENT_SHIFT`; nessuna altra timbratura aperta; mese non chiuso; servizio aperto o chi chiama è il TL (R-21, con la regola per la coda).
Logica: R-20, R-21, R-22, R-23, R-24, R-26. Se il server calcola fuori zona e `p_confirm_out_of_zone = false` e `p_offline = false` → errore `VALIDATION` con detail `{ "out_of_zone": true, "distance_m": 480 }` (il client mostra il foglio e richiama). Posizione null → trattata come fuori zona con distanza sconosciuta.
Ritorna: `{ time_entry_id, out_of_zone, distance_m, service_opened }`.
Notifiche: `out_of_zone` al TL se fuori zona; `service_opened` agli assegnati se ha aperto il servizio.

### `start_break` / `end_break`
`p_client_op_id`, `p_shift_id`, `p_device_at`, `p_device_now`. Solo il proprietario. La timbratura si trova da `p_shift_id` + `auth.uid()` (una per persona per turno): così un'azione in coda dopo un'entrata anch'essa in coda funziona, anche se il telefono non conosce ancora l'id della timbratura. `start_break` vietato se c'è una pausa aperta o una richiesta di fine in attesa.

### `request_end`
`p_client_op_id`, `p_shift_id`, `p_device_at`, `p_device_now`.
- Operatore non TL: chiude la pausa aperta e imposta `end_requested_at`. Notifica `end_requested` al TL (o agli admin se il TL non è in servizio).
- TL rimasto solo: chiude la sua timbratura e il servizio (R-31). Per il TL l'app richiede la rete (come le altre azioni del TL, `12`): non va in coda.
- TL con altri in servizio: errore `INVALID_STATE` (il client deve usare `transfer_team_leader` o `close_service`).
Ritorna: `{ status: 'requested' | 'closed', service_closed: boolean }`.

### `cancel_end_request`
`p_shift_id`. Solo il proprietario, solo se `end_requested_at is not null`. Online.

### `confirm_end` / `deny_end`
`p_time_entry_id`. TL del turno (non sulla propria) o admin. Solo se `end_requested_at is not null`. R-30, R-32b.

### `resolve_out_of_zone`
`p_time_entry_id`, `p_mode` (`'confirmed_on_site' | 'arrival_corrected'`), `p_arrival_at` (obbligatorio con `arrival_corrected`). TL del turno o admin; sulla propria timbratura solo un admin (`FORBIDDEN`). Solo se `out_of_zone = true`. R-36.

### `transfer_team_leader`
`p_shift_id`, `p_to_profile`. Solo il TL attuale. `p_to_profile` deve avere una timbratura aperta sullo stesso turno **senza** richiesta di fine in attesa, altrimenti `INVALID_STATE`. R-31.

### `close_service`
`p_shift_id`, `p_time_entry_ids uuid[]` (i selezionati). TL o admin. Gli id devono essere timbrature aperte di quel turno (`VALIDATION`); se chiama il TL, la sua è aggiunta sempre. Imposta `report_owner_id` = chi chiama, anche se il servizio resta aperto per chi non è stato selezionato. R-32, R-32b. Ritorna `{ closed_count, service_closed }`.

### `save_service_report`
`p_shift_id`, `p_notes text`. Solo `shifts.report_owner_id` o admin, appena `report_owner_id` è impostato: anche con il servizio ancora `open` per chi è rimasto (R-32, R-34). Max 2000 caratteri. Registro `service.report_saved`.

### `service_summary` (lettura)
`p_shift_id`. TL del turno, `report_owner_id`, admin. Ritorna i dati del report di servizio R-34: `{ first_in, last_out, people:[{profile_id,name,in,out,worked_min,break_min}], team_worked_min, expenses_cents, notes }`. `expenses_cents` solo se chi chiama può vedere le spese (admin o TL, R-34).

### `my_shift_report` (lettura)
`p_shift_id`. Solo i propri dati. Report personale R-35: `{ worked_min, break_min, expenses:[{category,amount_cents}], expenses_cents }`.

### `shift_history` (lettura)
`p_shift_id`. Chi può vedere il turno (`can_see_shift`). Ritorna `[{ at, action, text }]` (R-90), senza `before`/`after`.

---

## Pianificazione

### `check_conflicts` (lettura)
`p_draft jsonb`:
```json
{ "shift_id": null, "project_id": "uuid", "starts_at": "...", "ends_at": "...",
  "requires_k9": true,
  "assignments": [{ "profile_id": "uuid", "dog_id": "uuid|null", "is_team_leader": true }] }
```
Ritorna `{ warnings: [{ profile_id|null, code, level: 'warning'|'info', text }], count }` (R-11). `count` esclude `info`.

### `save_shift`
`p_draft jsonb` (come sopra + `is_open_ended`, `notes`, eventuale override del luogo, `updated_at` letto, null per un turno nuovo), `p_force boolean`. Solo admin. Logica R-10…R-17. Validazioni: almeno un operatore, profili attivi con `works_shifts`, cani attivi, progetto attivo, `updated_at` uguale (`STALE`), vincoli R-16. Ritorna `{ shift_id, forced_count, updated_at }`.

### `delete_shift`
`p_shift_id`. Solo admin. R-16 (annulla i cambi in attesa).

### `set_dog_status`
`p_dog_id`, `p_status`. Solo admin. R-80. Ritorna `{ affected_shift_ids }`.

---

## Cambi e ferie

### `swap_candidates` (lettura)
`p_shift_id`. Solo un assegnato al turno. Ritorna per ogni candidato `{ profile_id, name, is_k9, blocked: [testi], warnings: [testi] }` (R-61…R-63). Niente telefono né email.

### `request_swap`
`p_shift_id`, `p_to_profile`. R-60 (turno già iniziato: `SHIFT_STARTED`), R-61 (`p_to_profile` deve essere un candidato), R-62 (se bloccato: `SWAP_BLOCKED`). Notifica `swap_requested`.

### `respond_swap`
`p_swap_id`, `p_accept boolean`. Solo il destinatario, solo `pending`. R-64. Turno già iniziato: `SHIFT_STARTED` (la richiesta la annulla poi `job_swap_expiry`: un errore non può anche scrivere). Rifiuto: notifica `swap_declined`; bloccato: `swap_blocked`.

### `cancel_swap`
`p_swap_id`. Solo il richiedente, solo `pending`.

### `request_leave` / `cancel_leave` / `decide_leave` / `revoke_leave`
`request_leave(p_start date, p_end date, p_note text)`. `cancel_leave(p_leave_id)` (solo il richiedente, solo `pending`, → `cancelled`). `decide_leave(p_leave_id, p_approve boolean)` solo admin, non sulle proprie (`SELF_DECISION`, D-17). `revoke_leave(p_leave_id, p_reason text)` solo admin, solo `approved` con `end_date ≥ oggi` (`INVALID_STATE`), motivo di almeno 5 caratteri (`REASON_REQUIRED`), non sulle proprie (`SELF_DECISION`); notifica `leave_revoked`. R-50, R-51, R-52.

---

## Spese

### Caricare lo scontrino
Dal client, prima di `add_expense`:
1. genera `expense_id = uuid()`;
2. comprimi la foto (JPEG, lato lungo 1600 px, qualità 0.7);
3. `supabase.storage.from('receipts').upload('{uid}/{yyyy-mm}/{expense_id}.jpg', file, { upsert: false, contentType: 'image/jpeg' })`. `yyyy-mm` è il mese di `spent_on` (R-70).

### `add_expense`
| Parametro | Tipo |
|---|---|
| `p_client_op_id` | uuid (idempotenza della coda) |
| `p_expense_id` | uuid (stesso del file) |
| `p_category` | expense_category |
| `p_amount_cents` | integer |
| `p_device_at` | timestamptz, quando è stata salvata sul telefono. `spent_on` = sua data locale (R-70) |
| `p_device_now` | timestamptz |
| `p_vip_advance` | boolean |
| `p_project_id` | uuid, ignorato se c'è un turno attivo (R-72) |
| `p_receipt_path` | text, deve essere esattamente `{uid}/{yyyy-mm}/{p_expense_id}.jpg` (`VALIDATION`) ed esistere in `storage.objects` (`RECEIPT_REQUIRED`) |
| `p_note` | text, facoltativa |
| `p_offline` | boolean, true se arriva dalla coda (regola 8b) |

Crea la nota del mese se manca (R-70). Nota non `draft`: `REPORT_LOCKED`. Ritorna `{ expense_id, report_id, linked_shift_id }`.

### `delete_expense`
`p_expense_id`. Solo il proprietario, solo nota `draft`. Cancella la riga; il client poi cancella il file con la Storage API (la policy del bucket lo permette solo quando nessuna spesa punta più al file). Una funzione SQL non può cancellare in modo pulito un file dello Storage.

### `send_expense_report` / `reopen_expense_report`
`p_report_id`. Solo il proprietario. `send` solo da `draft` e dall'ultimo giorno del mese (`REPORT_TOO_EARLY`); `reopen` solo da `rejected`. R-74, R-75.

### `decide_expense_report`
`p_report_id`, `p_approve boolean`, `p_approved_expense_ids uuid[]` (con approve), `p_reason text` (obbligatorio con reject). Solo admin, solo nota `sent`, non la propria (`SELF_DECISION`). R-75.

### Vedere lo scontrino
Non è una RPC: Postgres non può firmare URL dello Storage. Il client chiama `supabase.storage.from('receipts').createSignedUrl(receipt_path, 600)`. Chi può lo decide la policy di lettura del bucket (proprietario, oppure admin se la spesa non è in bozza, D-68; `03`). (Prima c'era una RPC `receipt_url`.)

---

## Ore e mese

### `correct_time_entry`
`p_time_entry_id`, `p_clock_in_at`, `p_clock_out_at` (nullable), `p_clear_out_of_zone boolean`, `p_reason text`. Solo admin; sulla propria vedi D-17. R-40, R-41, R-32b.

### `close_month` / `reopen_month`
`close_month(p_month date)`, `reopen_month(p_month date, p_reason text)`. Solo admin. R-42.

### `hours_report` (lettura)
`p_from date`, `p_to date`, `p_profile_id uuid null`, `p_project_id uuid null`, `p_status text null` (`'out_of_zone'|'open'|'end_requested'|'corrected'|'closed_by_tl'|'clock_skew'|'never_opened'`). Solo admin. Ritorna righe `{ time_entry_id, profile, project, day, planned_start, planned_end, clock_in, clock_out, worked_min, flags[] }` e totali per operatore × progetto. Senza filtro, o con `never_opened`, restituisce anche i turni passati con il servizio mai aperto (`06`): una riga per assegnato, senza `time_entry_id`, con `flags = ['never_opened']`.

---

## SOS, utenti, notifiche

### `send_sos`
`p_client_op_id`, `p_lat`, `p_lng`, `p_accuracy_m` (nullable), `p_device_at`, `p_device_now`. R-85: scrive i destinatari in `sos_alerts` (`full` / `low`) e notifica `sos` o `sos_low`.

### `respond_sos`
`p_sos_id`, `p_response` (`accepted` | `declined`). Solo chi l'ha ricevuto (riga in `sos_alerts`, altrimenti `FORBIDDEN`), finché l'SOS non è gestito (`INVALID_STATE`); risposta non valida `VALIDATION`. Si può cambiare risposta. Scrive `response` e `responded_at` (D-69 S-2, schermata M-22b).

### `update_sos_position`
`p_sos_id`, `p_lat`, `p_lng`, `p_accuracy_m` (nullable). Solo chi l'ha mandato (`FORBIDDEN`), finché l'SOS è aperto (`INVALID_STATE`); coordinate mancanti o fuori intervallo, precisione negativa `VALIDATION`. Sovrascrive `lat`, `lng`, `accuracy_m` e mette `position_at = app_now()`; niente registro (sono coordinate). Non passa dalla coda offline (D-69 S-8, R-85).

### `sos_live_*` (D-69 S-9, D-75)
Le chiama solo la Edge Function `sos-live`, con il JWT di chi chiama (non i telefoni direttamente), prima e dopo ogni chiamata all'SFU. `sos_live_publish_check(p_sos_id)`: solo chi l'ha mandato (`FORBIDDEN`), a SOS aperto (`INVALID_STATE`). `sos_live_started(p_sos_id, p_session_id, p_tracks)`: registra la diretta, `live_at = app_now()`, chiude la diretta precedente e chi la guardava (ritorna le sessioni da chiudere sull'SFU); sessione o tracce mancanti `VALIDATION`. `sos_live_stop(p_sos_id)`: chi l'ha mandato ferma la diretta, `live_at = null`. `sos_live_view_check(p_sos_id)`: admin, TL del turno o destinatario (`sos_alerts`), mai chi l'ha mandato (`FORBIDDEN`); SOS chiuso o nessuna diretta `INVALID_STATE`; ritorna la sessione e le tracce da prendere. `sos_live_viewer_started(p_sos_id, p_session_id, p_tracks)`, `sos_live_session(p_session_id)` (solo la propria sessione, `FORBIDDEN`; a SOS chiuso `INVALID_STATE`), `sos_live_viewer_ended(p_session_id)`. Trigger `sos_live_on_resolve`: alla chiusura dell'SOS chiude tutte le sessioni, `live_at = null` e chiede a `sos-live` (pg_net, header segreto) di chiuderle sull'SFU.

### `resolve_sos`
`p_sos_id`, `p_reason` (facoltativo). Chiude l'SOS (D-69 S-6): chi l'ha mandato senza motivo; admin o TL del turno al suo posto solo con un motivo di almeno 5 caratteri (`REASON_REQUIRED`), altri `FORBIDDEN`. Solo se non è già chiuso (`INVALID_STATE`). Imposta `resolved_by`, `resolved_at`, `closed_reason`; registro `sos.resolved` con il motivo; notifica `sos_resolved` a chi l'ha mandato (se non l'ha chiuso lui) e agli altri destinatari (`sos_alerts`), mai a chi chiude. R-85, schermata M-22b.

### `report_sos`
`p_sos_id`, `p_text` (5–2000 caratteri, altrimenti `VALIDATION`). Solo a SOS chiuso (`INVALID_STATE`); lo scrive chi l'ha accettato per primo, un admin lo completa o lo corregge (altri `FORBIDDEN`). Imposta `report`, `report_by`, `report_at` (D-69 S-6).

### Creare, disattivare utenti e azzerare l'MFA
Non sono RPC: servono la service role, che non sta in Postgres. Il pannello chiama direttamente le Edge Functions `invite-user`, `set-user-active` e `reset-mfa` (vedi sotto). (Prima c'era una RPC `admin_create_user` che chiamava la Edge Function: Postgres non può aspettare in modo affidabile una chiamata HTTP dentro una transazione.)

### `mark_notifications_read`
`p_ids uuid[]` oppure `p_all boolean`. Solo le proprie.

### `mark_channel_read`
`p_channel_id`, `p_seen boolean`. Membro del canale. Upsert su `chat_members`: `last_read_at = app_now()`; con `p_seen` aggiorna anche `last_seen_at` (il telefono la chiama ogni 30 s mentre il canale è aperto, per non ricevere push di quel canale).

### `register_push_token` / `unregister_push_token`
`register_push_token(p_token, p_platform, p_web_keys jsonb null)`: upsert per `token`; se il token era di un altro utente (stesso telefono, altra persona), passa a chi chiama. `unregister_push_token(p_token)`: al logout, prima di chiudere la sessione. Senza questo, chi esce continuerebbe a ricevere SOS e notifiche di chi entra dopo sullo stesso telefono.

---

## Edge Functions (`supabase/functions/`)

Ogni Edge Function chiamata dal pannello verifica da sola il JWT: utente attivo, ruolo giusto e `aal = 'aal2'`. Le funzioni chiamate dal database (`push`, `archive-expense-report`) controllano un header segreto (`PUSH_WEBHOOK_SECRET`), altrimenti chiunque conosca l'URL potrebbe mandare notifiche o generare PDF.

Limiti di Supabase Free per ogni chiamata: 2 s di CPU (l'attesa di rete verso Storage, Expo o Web Push non conta), 256 MB di memoria, 150 s di durata. Ogni funzione qui sotto fa poco calcolo: niente elaborazione di immagini, niente ZIP sul server, un PDF per chiamata. I tempi reali si misurano in T-08.

| Nome | Trigger | Cosa fa |
|---|---|---|
| `push` | Database webhook su `insert` in `notifications` (header segreto) | Legge i token del destinatario, manda via Expo Push (Android) o Web Push con VAPID (PWA, `platform = 'web'`) con titolo e testo da i18n nella lingua del profilo, imposta `pushed_at`. Il link della notifica: su Android `ephorax://{percorso}`, su Web Push `data.url` = indirizzo della PWA + `/{percorso}` (`11`). Token non validi: li cancella |
| `invite-user` | HTTP POST dal pannello (admin, aal2) | Crea l'utente con `auth.admin.inviteUserByEmail` (l'email parte dall'SMTP personalizzato, D-27), poi il profilo (con `email`) e, se K9, la certificazione `k9`, in quest'ordine; se il profilo fallisce cancella l'utente Auth. Con `resend: true` reinvia l'invito (A-13). Registro `user.created` |
| `request-link` | HTTP POST senza sessione (chiave anonima), `{ email }` | D-78: dalla pagina del link scaduto. Se l'email è di un utente attivo: mai entrato → nuovo invito (`inviteUserByEmail`), già entrato → link per scegliere una nuova password (`resetPasswordForEmail`); indirizzo di ritorno con `?link=` (D-77). Risposta sempre `{ sent: true }`, anche per email sconosciute o utenti disattivati |
| `set-user-active` | HTTP POST dal pannello (admin, aal2) | `profiles.active` true/false; disattivando revoca le sessioni (`auth.admin.signOut` per l'utente) e toglie i suoi token push. Rifiuta su sé stessi e sull'ultimo admin attivo (`LAST_ADMIN`, `15`). Registro `user.deactivated` / `user.reactivated` |
| `reset-mfa` | HTTP POST dal pannello (admin, aal2), `{ profile_id }` | Per un admin che ha perso il telefono dell'autenticatore: elenca i suoi fattori (`auth.admin.mfa.listFactors`), li cancella (`auth.admin.mfa.deleteFactor`) e revoca le sue sessioni. Al prossimo accesso rifà la configurazione TOTP (M-01b). Mai su sé stessi (`FORBIDDEN`). Registro `user.mfa_reset` |
| `export-hours` | HTTP POST dal pannello (admin, aal2) | Excel (exceljs) o PDF (pdf-lib) delle ore: per operatore × progetto, e dettaglio timbrature. Parametri come `hours_report` + `format`. Per ogni mese intero compreso nel periodo scrive `hours.exported` nel registro (serve a R-95) |
| `export-expenses` | HTTP POST dal pannello (admin, aal2) | Excel o PDF delle spese approvate del mese, separate in "Da rimborsare" e "Da fatturare al VIP". Per ogni riga il codice dello scontrino e un link alla nota nel pannello (che richiede l'accesso), **non** URL firmati: scadrebbero dopo 10 minuti, oppure, se lunghi, girerebbero in un file condiviso. Lo ZIP dei PDF di archivio non passa di qui: lo crea il pannello (R-78) |
| `archive-expense-report` | Trigger `archive_on_approve` su `expense_reports` all'invio e all'approvazione (`04`, pg_net con header segreto; D-68: all'invio crea il PDF dell'invio in `sent_pdf_path`) e HTTP POST dal pannello (admin, aal2) per **Genera** | R-78: una nota per chiamata. Legge righe e foto, crea il PDF con pdf-lib incorporando i JPEG così come sono (nessuna ricodifica), lo salva in `archives`, imposta `archive_path` e `archive_status = 'ready'`. Rifiuta una nota non `approved` o già `purged` |
| `sos-live` | HTTP POST dall'app (JWT di chi chiama) e dal trigger `sos_live_on_resolve` (header segreto) | D-69 S-9, D-75: diretta audio/video dell'SOS attraverso il Cloudflare Realtime SFU (`https://rtc.live.cloudflare.com/v1/apps/{CF_REALTIME_APP_ID}/…`, token `CF_REALTIME_TOKEN` solo qui). Azioni: `publish` (offerta SDP di chi l'ha mandato → nuova sessione, tracce locali `audio`/`video` → risposta SDP), `stop`, `view` (nuova sessione con le tracce remote di chi l'ha mandato → offerta SDP dell'SFU), `answer` (risposta SDP di chi guarda → `renegotiate`), `leave`, `close` (solo dal database: chiude le tracce con `force`). Prima di ogni chiamata all'SFU chiede alle RPC `sos_live_*` se si può. Niente registrazione. Senza `CF_REALTIME_*` risponde `INVALID_STATE` |
| `purge-receipts` | HTTP POST dal pannello (admin, aal2), `{ month }` | R-78: per le note `approved` con PDF scaricato **e** copiato dal backup (`archive_downloaded_at`, `archive_backed_up_at`), cancella le foto originali e il PDF dallo storage, aggiorna spese e note, scrive il registro. Ritorna `{ reports, files, freed_mb }` |

Lo scaricamento del PDF passa da `createSignedUrl` sul bucket `archives` più la RPC `mark_archive_downloaded(p_report_ids uuid[])` (solo admin). La RPC `storage_status()` (solo admin) restituisce l'ultima riga di `storage_usage`, la crescita mensile, i mesi di autonomia stimati e `warn boolean` per il banner di R-79.

Job pianificati: **funzioni SQL** chiamate da pg_cron, non Edge Functions (non serve HTTP né service role; le notifiche partono comunque dal webhook di `notifications`):

| Funzione | pg_cron | Cosa fa |
|---|---|---|
| `job_overtime()` | ogni 10 minuti | R-33 |
| `job_cert_expiry()` | ogni ora, agisce alle 08 di Roma | R-82 |
| `job_end_request_reminder()` | ogni 10 minuti | richieste di fine in attesa da più di 30 min dall'ultimo avviso → di nuovo `end_requested` a TL e admin (D-09) |
| `job_swap_expiry()` | ogni 10 minuti | Cambi `pending` su turni iniziati → `cancelled`, notifica `swap_cancelled` |
| `job_retention()` | ogni giorno alle 03 UTC, agisce il 1° del mese | R-95: solo mesi chiusi ed esportati, altrimenti `retention_blocked` agli admin |
| `job_cleanup_ops()` | ogni giorno | cancella `client_ops` più vecchie di 30 giorni e le notifiche più vecchie di `notification_keep_days` (90) |
| `job_storage_usage()` | ogni giorno alle 04 UTC | R-79: misura lo spazio, `storage_low` agli admin una volta a settimana se serve |
| `job_backup_check()` | ogni ora, agisce alle 10 di Roma | se in `job_runs` non c'è un backup riuscito (`job = 'backup'`) nelle ultime `backup_alert_after_hours` (36), notifica `backup_missing` agli admin (`15`) |

pg_cron lavora in UTC: i job a orario di Roma girano ogni ora e controllano l'ora locale dentro la funzione. Ogni job giornaliero o mensile scrive `job_runs(job, run_key)` prima di agire: se la riga c'è già, non fa niente (niente doppi invii con il cambio d'ora o un riavvio).

## Realtime

Abbonamenti dal client (canali Supabase Realtime con filtri, RLS applicata):

| Schermata | Tabella | Filtro |
|---|---|---|
| Servizio (TL) | `time_entries`, `breaks` | `shift_id=eq.{id}` (`breaks.shift_id` esiste apposta) |
| Timbra | `time_entries` | `profile_id=eq.{uid}` (per vedere la conferma del TL, anche prima di conoscere l'id) |
| Timbra (servizio non aperto) | `shifts` | `id=eq.{turno corrente}` (si sblocca quando il TL apre) |
| Chat | `chat_messages` | `channel_id=eq.{id}` |
| Badge e notifiche | `notifications` | `profile_id=eq.{uid}` |
| SOS ricevuto (M-22b) | `sos_events` | `id=eq.{id}` (si vede subito se un altro l'ha gestito) |
| Calendario admin | `shifts`, `shift_assignments` | nessuno (invalidare la query della settimana) |
