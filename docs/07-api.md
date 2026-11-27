# 07 · API (funzioni RPC ed Edge Functions)

Tutte le RPC sono funzioni Postgres in `supabase/migrations/0003_rpc.sql`:

```sql
create function nome(p_... ) returns jsonb
language plpgsql security definer set search_path = public as $$ ... $$;
revoke all on function nome from public;
grant execute on function nome to authenticated;
```

Chiamata dal client: `supabase.rpc('nome', { p_x: ... })`. Ogni input ha uno schema zod in `packages/shared/src/schemas/<nome>.ts` con lo **stesso nome dei parametri**.

## Regole comuni a tutte le RPC

1. Prima riga: `perform assert_active_user();` (utente loggato, `profiles.active = true`, altrimenti `NOT_AUTHENTICATED`).
2. Controllo permessi secondo `03-ruoli-e-permessi.md`, altrimenti `FORBIDDEN`.
3. Lock della riga principale con `select ... for update` prima di cambiarla.
4. Se tocca una timbratura: controllo mese chiuso (R-41), altrimenti `MONTH_CLOSED`.
5. Scrive in `audit_log` e `notifications` **nella stessa transazione**.
6. Restituisce `jsonb_build_object('ok', true, 'data', ...)`.
7. L'ora corrente si legge sempre con `app_now()`, mai con `now()` (serve ai test, vedi `13-test-e-accettazione.md`).
8. Errori: `raise exception using errcode = 'P0001', message = '<CODICE>', detail = '<json con dettagli>'`. Il client legge `error.message` e mostra il testo da i18n `errors.<CODICE>`.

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
| `FUTURE_TIME` | L'orario non può essere nel futuro. |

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
| `p_confirm_out_of_zone` | boolean | true se l'utente ha confermato il foglio fuori zona |
| `p_offline` | boolean | true se arriva dalla coda |

Logica: R-20, R-21, R-22, R-23, R-24, R-26. Se il server calcola fuori zona e `p_confirm_out_of_zone = false` e `p_offline = false` → errore `VALIDATION` con detail `{ "out_of_zone": true, "distance_m": 480 }` (il client mostra il foglio e richiama). Posizione null → trattata come fuori zona con distanza sconosciuta.
Ritorna: `{ time_entry_id, out_of_zone, distance_m, service_opened }`.
Notifiche: `out_of_zone` al TL se fuori zona; `service_opened` agli assegnati se ha aperto il servizio.

### `start_break` / `end_break`
`p_client_op_id`, `p_time_entry_id`, `p_device_at`, `p_device_now`. Solo il proprietario. `start_break` vietato se c'è una pausa aperta o una richiesta di fine in attesa.

### `request_end`
`p_client_op_id`, `p_time_entry_id`, `p_device_at`, `p_device_now`.
- Operatore non TL: imposta `end_requested_at`. Notifica `end_requested` al TL (o agli admin se il TL non è in servizio).
- TL rimasto solo: chiude la sua timbratura e il servizio (R-31).
- TL con altri in servizio: errore `INVALID_STATE` (il client deve usare `transfer_team_leader` o `close_service`).
Ritorna: `{ status: 'requested' | 'closed', service_closed: boolean }`.

### `cancel_end_request`
`p_time_entry_id`. Solo il proprietario, solo se `end_requested_at is not null`.

### `confirm_end` / `deny_end`
`p_time_entry_id`. TL del turno o admin. R-30.

### `resolve_out_of_zone`
`p_time_entry_id`, `p_mode` (`'confirmed_on_site' | 'arrival_corrected'`), `p_arrival_at` (obbligatorio con `arrival_corrected`). TL del turno o admin. R-36.

### `transfer_team_leader`
`p_shift_id`, `p_to_profile`. Solo il TL attuale. `p_to_profile` deve avere una timbratura aperta sullo stesso turno. R-31.

### `close_service`
`p_shift_id`, `p_time_entry_ids uuid[]` (i selezionati). TL o admin. R-32. Ritorna `{ closed_count, service_closed }`.

### `save_service_report`
`p_shift_id`, `p_notes text`. Solo chi era TL alla chiusura o admin. Max 2000 caratteri.

### `service_summary` (lettura)
`p_shift_id`. Ritorna i dati del report di servizio R-34: `{ first_in, last_out, people:[{profile_id,name,in,out,worked_min,break_min}], team_worked_min, expenses_cents, notes }`.

### `my_shift_report` (lettura)
`p_shift_id`. Report personale R-35: `{ worked_min, break_min, expenses:[{category,amount_cents}], expenses_cents }`.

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
`p_draft jsonb` (come sopra + `is_open_ended`, `notes`, eventuale override del luogo), `p_force boolean`. Planner+. Logica R-10…R-17. Ritorna `{ shift_id, forced_count }`.

### `delete_shift`
`p_shift_id`. Planner+. R-16.

### `set_dog_status`
`p_dog_id`, `p_status`. Planner+. R-80. Ritorna `{ affected_shift_ids }`.

---

## Cambi e ferie

### `swap_candidates` (lettura)
`p_shift_id`. Ritorna per ogni candidato `{ profile_id, name, is_k9, blocked: [testi], warnings: [testi] }` (R-61…R-63).

### `request_swap`
`p_shift_id`, `p_to_profile`. R-60, R-62 (se bloccato: `SWAP_BLOCKED`). Notifica `swap_requested`.

### `respond_swap`
`p_swap_id`, `p_accept boolean`. Solo il destinatario. R-64.

### `cancel_swap`
`p_swap_id`. Solo il richiedente, solo `pending`.

### `request_leave` / `cancel_leave` / `decide_leave`
`request_leave(p_start date, p_end date, p_note text)`. `cancel_leave(p_leave_id)`. `decide_leave(p_leave_id, p_approve boolean)` solo admin. R-50, R-51.

---

## Spese

### Caricare lo scontrino
Dal client, prima di `add_expense`:
1. genera `expense_id = uuid()`;
2. comprimi la foto (JPEG, lato lungo 1600 px, qualità 0.7);
3. `supabase.storage.from('receipts').upload('{uid}/{yyyy-mm}/{expense_id}.jpg', file)`.

### `add_expense`
| Parametro | Tipo |
|---|---|
| `p_expense_id` | uuid (stesso del file) |
| `p_category` | expense_category |
| `p_amount_cents` | integer |
| `p_spent_on` | date (default oggi) |
| `p_vip_advance` | boolean |
| `p_project_id` | uuid, ignorato se c'è un turno attivo (R-72) |
| `p_receipt_path` | text, deve esistere nello storage e iniziare con `{uid}/` |
| `p_note` | text, facoltativa |

Crea la nota del mese se manca (R-70). Ritorna `{ expense_id, report_id, linked_shift_id }`.

### `delete_expense`
`p_expense_id`. Solo il proprietario, solo nota `draft`. Cancella anche il file.

### `send_expense_report` / `reopen_expense_report`
`p_report_id`. Solo il proprietario. R-74, R-75.

### `decide_expense_report`
`p_report_id`, `p_approve boolean`, `p_approved_expense_ids uuid[]` (con approve), `p_reason text` (obbligatorio con reject). Solo admin. R-75.

### `nudge_expense_report`
`p_report_id` oppure `p_all boolean`. Solo admin. R-77. Ritorna `{ nudged_count }`.

### `receipt_url` (lettura)
`p_expense_id`. Proprietario o admin. Ritorna un URL firmato valido 600 s.

---

## Ore e mese

### `correct_time_entry`
`p_time_entry_id`, `p_clock_in_at`, `p_clock_out_at` (nullable), `p_clear_out_of_zone boolean`, `p_reason text`. Solo admin. R-40, R-41.

### `close_month` / `reopen_month`
`close_month(p_month date)`, `reopen_month(p_month date, p_reason text)`. Solo admin. R-42.

### `hours_report` (lettura)
`p_from date`, `p_to date`, `p_profile_id uuid null`, `p_project_id uuid null`, `p_status text null` (`'out_of_zone'|'open'|'corrected'|'closed_by_tl'`). Planner+. Ritorna righe `{ time_entry_id, profile, project, day, planned_start, planned_end, clock_in, clock_out, worked_min, flags[] }` e totali per operatore × progetto.

---

## SOS, utenti, notifiche

### `send_sos`
`p_client_op_id`, `p_lat`, `p_lng`, `p_accuracy_m` (nullable), `p_device_at`. R-85.

### `resolve_sos`
`p_sos_id`. Admin o TL destinatario.

### `admin_create_user`
`p_email`, `p_full_name`, `p_phone`, `p_system_role`, `p_works_shifts`, `p_is_k9`. Solo admin. Crea l'utente Auth con invito via email (Edge Function `invite-user`, perché serve la service role), il profilo e le iscrizioni ai canali.

### `mark_notifications_read`
`p_ids uuid[]` oppure `p_all boolean`.

### `register_push_token`
`p_token`, `p_platform`. Upsert su `push_tokens`.

---

## Edge Functions (`supabase/functions/`)

| Nome | Trigger | Cosa fa |
|---|---|---|
| `push` | Database webhook su `insert` in `notifications` | Legge i token del destinatario, manda via Expo Push con titolo e testo da i18n nella lingua del profilo, imposta `pushed_at`. Token non validi: li cancella |
| `invite-user` | chiamata da `admin_create_user` | `auth.admin.inviteUserByEmail` |
| `export-hours` | HTTP POST dal pannello (JWT admin/planner) | Excel o PDF delle ore: per operatore × progetto, e dettaglio timbrature. Parametri come `hours_report` + `format` |
| `export-expenses` | HTTP POST dal pannello (JWT admin) | Excel o PDF delle spese approvate del mese, separate in "Da rimborsare" e "Da fatturare al VIP", con link firmati agli scontrini |
| `cron-overtime` | pg_cron ogni 10 minuti | R-33 |
| `cron-cert-expiry` | pg_cron ogni giorno 08:00 Europe/Rome | R-82 |
| `cron-expense-reminder` | pg_cron ogni giorno 09:00 | R-77 automatico, solo nei giorni 1, 2, 3 |
| `cron-swap-expiry` | pg_cron ogni 10 minuti | Cambi `pending` su turni iniziati → `cancelled` |
| `cron-retention` | pg_cron il 1° del mese 03:00 | R-95 |

pg_cron lavora in UTC: converti gli orari di Roma tenendo conto dell'ora legale (chiama ogni ora e controlla l'ora locale dentro la funzione).

## Realtime

Abbonamenti dal client (canali Supabase Realtime con filtri, RLS applicata):

| Schermata | Tabella | Filtro |
|---|---|---|
| Servizio (TL) | `time_entries`, `breaks` | `shift_id=eq.{id}` |
| Timbra | `time_entries` | `id=eq.{mia}` (per vedere la conferma del TL) |
| Chat | `chat_messages` | `channel_id=eq.{id}` |
| Badge e notifiche | `notifications` | `profile_id=eq.{uid}` |
| Calendario admin | `shifts`, `shift_assignments` | nessuno (invalidare la query della settimana) |
