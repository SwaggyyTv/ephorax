# 06 · Stati e flussi

Macchine a stati delle entità principali. Una transizione non elencata qui è **vietata**: la RPC deve rifiutarla con `INVALID_STATE`.

## Servizio (`shifts.service_status`)

```
not_open ──punch_in del TL──▶ open ──close_service (nessuno resta) / fine del TL da solo──▶ closed
```

| Da | A | Chi | RPC |
|---|---|---|---|
| `not_open` | `open` | TL del turno | `punch_in` (prima timbratura del TL) |
| `open` | `closed` | TL o admin | `close_service` quando non resta nessuno in servizio, oppure `request_end` del TL rimasto solo |

Un servizio `closed` non si riapre. Le correzioni successive passano da R-40.

## Timbratura (`time_entries`)

Stato derivato, non salvato:

| Stato | Condizione |
|---|---|
| `working` | `clock_out_at is null`, nessuna pausa aperta, `end_requested_at is null` |
| `on_break` | `clock_out_at is null`, una pausa con `ended_at is null` |
| `end_requested` | `clock_out_at is null`, `end_requested_at is not null` |
| `done` | `clock_out_at is not null` |

```
(nessuna) ──punch_in──▶ working ⇄ on_break        (start_break / end_break)
working | on_break ──request_end (operatore)──▶ end_requested
end_requested ──cancel_end_request──▶ working
end_requested ──deny_end (TL)──▶ working
end_requested ──confirm_end (TL/admin)──▶ done
working | on_break ──request_end (TL)──▶ done      (il TL non chiede conferma, R-31)
working | on_break | end_requested ──close_service (TL, selezionato)──▶ done
working | on_break ──transfer_team_leader (TL uscente)──▶ done
```

Durante `end_requested` si può ancora andare in pausa? **No**: Pausa è disabilitata finché la richiesta è in attesa.

## Nota spese (`expense_reports.status`)

```
draft ──send_expense_report──▶ sent ──decide (approve)──▶ approved
                                 └──decide (reject)───▶ rejected ──reopen_expense_report──▶ draft
```

Righe (`expenses.status`) seguono la nota: `draft` → `sent` → `approved` | `rejected`. Con la nota `approved`, alcune righe possono essere `rejected` (spunta tolta).

## Ferie (`leave_requests.status`)

```
pending ──decide_leave──▶ approved | rejected
```
Nessuna modifica dopo la decisione. L'operatore può annullare solo se `pending` (`cancel_leave`, cancella la riga).

## Cambio turno (`shift_swaps.status`)

```
pending ──respond_swap(accept) + requisiti ok──▶ accepted
pending ──respond_swap(accept) + requisiti mancanti──▶ blocked
pending ──respond_swap(decline)──▶ declined
pending ──cancel_swap (richiedente)──▶ cancelled
pending ──il turno inizia──▶ cancelled (job)
```

## Mese (`month_closures`)

```
aperto ──close_month──▶ chiuso ──reopen_month(motivo)──▶ aperto
```

## Flussi end-to-end

Ogni flusso ha un "Provalo" nel mockup (scheda "Mappa dei workflow"). I passi sono quelli, con queste RPC:

| # | Flusso | RPC in ordine |
|---|---|---|
| F1 | Pianificare un turno | `check_conflicts` (mentre si compila) → `save_shift` (`p_force` se ci sono avvisi) |
| F2 | Gestire un turno dal telefono | lettura scheda → `save_shift` / `delete_shift` (planner) oppure azioni TL |
| F3 | Timbrare l'entrata | `punch_in` (fuori zona: conferma lato client, poi `punch_in` con `p_confirm_out_of_zone = true`) |
| F4 | Timbrare senza rete | coda locale → `punch_in` con `device_at`, `device_now` al ritorno della rete |
| F5 | Chiudere il turno per tutti | `close_service` → `save_service_report` |
| F6 | Aprire e concludere il servizio | `punch_in` (TL) … `request_end` (operatori) → `confirm_end` … TL: `transfer_team_leader` oppure `close_service` → `save_service_report` |
| F7 | Spesa durante il servizio | upload foto → `add_expense` (shift collegato in automatico) |
| F8 | Cambio turno | `swap_candidates` → `request_swap` → `respond_swap` |
| F9 | Ferie | `request_leave` → `decide_leave` |
| F10 | Nota spese mensile | `add_expense`… → `send_expense_report` → `decide_expense_report` (→ `reopen_expense_report` → `send_expense_report`) |
| F11 | Scheda operatore | update diretti su `profiles`, `operator_certifications` (RLS planner+) |
| F12 | Chiusura del mese | `correct_time_entry`… → `close_month` → export |
| F13 | Cane infortunato | `set_dog_status` → il calendario mostra gli avvisi → `save_shift` con un altro cane |
