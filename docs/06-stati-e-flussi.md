# 06 · Stati e flussi

Macchine a stati delle entità principali. Una transizione non elencata qui è **vietata**: la RPC deve rifiutarla con `INVALID_STATE`.

## Servizio (`shifts.service_status`)

```
not_open ──punch_in del TL──▶ open ──close_service (nessuno resta) / fine del TL da solo──▶ closed
```

| Da | A | Chi | RPC |
|---|---|---|---|
| `not_open` | `open` | TL del turno | `punch_in` (prima timbratura del TL) |
| `open` | `closed` | TL, admin o sistema | in automatico quando non resta nessuna timbratura aperta (R-32b), qualunque RPC l'abbia chiusa: `close_service`, `request_end` del TL rimasto solo, `confirm_end`, `transfer_team_leader`, `correct_time_entry` |

Un servizio `closed` non si riapre. Le correzioni successive passano da R-40. Un turno `not_open` che finisce la finestra R-20 senza entrate resta `not_open` (nessuno si è presentato) e compare agli admin in Ore come "Servizio mai aperto" (`hours_report` lo restituisce con stato `never_opened`, A-09 e M-27).

Il report del servizio ha un autore, `report_owner_id`, che non dipende dallo stato: `close_service` lo imposta anche se il servizio resta `open` per chi è rimasto (R-32), e `save_service_report` funziona da quel momento.

## Timbratura (`time_entries`)

Stato derivato, non salvato:

| Stato | Condizione |
|---|---|
| `working` | `clock_out_at is null`, nessuna pausa aperta, `end_requested_at is null` |
| `on_break` | `clock_out_at is null`, una pausa con `ended_at is null`, `end_requested_at is null` |
| `end_requested` | `clock_out_at is null`, `end_requested_at is not null` (nessuna pausa aperta: `request_end` la chiude) |
| `done` | `clock_out_at is not null` |

```
(nessuna) ──punch_in──▶ working ⇄ on_break        (start_break / end_break)
working | on_break ──request_end (operatore)──▶ end_requested
end_requested ──cancel_end_request──▶ working
end_requested ──deny_end (TL)──▶ working
end_requested ──confirm_end (TL/admin)──▶ done
working | on_break ──request_end (TL rimasto solo)──▶ done      (il TL non chiede conferma, R-31)
working | on_break | end_requested ──close_service (TL/admin, selezionato)──▶ done   (uscita = end_requested_at se c'era)
working | on_break ──transfer_team_leader (TL uscente)──▶ done
working | on_break | end_requested ──correct_time_entry con uscita (admin)──▶ done
done ──correct_time_entry──▶ done                (cambia gli orari, non riapre)
```

`request_end` da `on_break` chiude prima la pausa all'ora della richiesta.

Durante `end_requested` si può ancora andare in pausa? **No**: Pausa è disabilitata finché la richiesta è in attesa.

## Nota spese (`expense_reports.status`)

```
draft ──send_expense_report (dall'ultimo giorno del mese, R-74)──▶ sent ──decide (approve)──▶ approved
                                 └──decide (reject)───▶ rejected ──reopen_expense_report──▶ draft
```
`approved` è finale. `add_expense` e `delete_expense` solo in `draft`.

Righe (`expenses.status`) seguono la nota: `draft` → `sent` → `approved` | `rejected`. Con la nota `approved`, alcune righe possono essere `rejected` (spunta tolta).

Archivio di una nota approvata (`expense_reports.archive_status`, R-78):

```
none ──archive-expense-report (trigger all'approvazione, o Genera in A-10)──▶ ready
ready ──purge-receipts (PDF scaricato e copiato dal backup)──▶ purged
```
`purged` è finale: le foto non ci sono più e il PDF non si rigenera.

## Ferie (`leave_requests.status`)

```
pending ──decide_leave──▶ approved | rejected
pending ──cancel_leave (richiedente)──▶ cancelled
approved ──revoke_leave (admin, motivo, ferie non ancora finite)──▶ cancelled      (R-52, D-16)
```
Nessuna modifica dopo la decisione. L'operatore può annullare solo se `pending`; la riga resta con `status = 'cancelled'`. Ferie già approvate le annulla solo un admin, con motivo (R-52).

## Cambio turno (`shift_swaps.status`)

```
pending ──respond_swap(accept) + requisiti ok──▶ accepted
pending ──respond_swap(accept) + requisiti mancanti──▶ blocked
pending ──respond_swap(decline)──▶ declined
pending ──cancel_swap (richiedente)──▶ cancelled
pending ──il turno inizia──▶ cancelled (job_swap_expiry; respond_swap dopo l'inizio risponde SHIFT_STARTED)
pending ──save_shift toglie il richiedente o cambia gli orari / delete_shift──▶ cancelled (R-16)
```

## Mese (`month_closures`)

```
aperto ──close_month──▶ chiuso ──reopen_month(motivo)──▶ aperto
```

## SOS (`sos_events`)

```
aperto (resolved_at null) ──resolve_sos (chi l'ha mandato; admin o TL del turno con motivo, D-69 S-6)──▶ chiuso
```
Un SOS gestito non si riapre. Uno nuovo si manda con un'altra pressione.

## Flussi end-to-end

Ogni flusso ha un "Provalo" nel mockup (scheda "Mappa dei workflow"). I passi sono quelli, con queste RPC:

| # | Flusso | RPC in ordine |
|---|---|---|
| F1 | Pianificare un turno | `check_conflicts` (mentre si compila) → `save_shift` (`p_force` se ci sono avvisi) |
| F2 | Gestire un turno dal telefono | lettura scheda → `save_shift` / `delete_shift` (admin) oppure azioni TL |
| F3 | Timbrare l'entrata | `punch_in` (fuori zona: conferma lato client, poi `punch_in` con `p_confirm_out_of_zone = true`) |
| F4 | Timbrare senza rete | coda locale → `punch_in` con `device_at`, `device_now` al ritorno della rete |
| F5 | Chiudere il turno per tutti | `close_service` → `save_service_report` |
| F6 | Aprire e concludere il servizio | `punch_in` (TL) … `request_end` (operatori) → `confirm_end` … TL: `transfer_team_leader` oppure `close_service` → `save_service_report` |
| F7 | Spesa durante il servizio | upload foto → `add_expense` (shift collegato in automatico) |
| F8 | Cambio turno | `swap_candidates` → `request_swap` → `respond_swap` |
| F9 | Ferie | `request_leave` → `decide_leave` (→ `revoke_leave` se l'operatore chiede al coordinatore di annullarle) |
| F10 | Nota spese mensile | `add_expense`… → `send_expense_report` → `decide_expense_report` (→ `reopen_expense_report` → `send_expense_report`) |
| F11 | Scheda operatore | update diretti su `profiles`, `operator_certifications` (RLS admin) |
| F12 | Chiusura del mese | `correct_time_entry`… → `close_month` → export |
| F13 | Cane infortunato | `set_dog_status` → il calendario mostra gli avvisi → `save_shift` con un altro cane |
