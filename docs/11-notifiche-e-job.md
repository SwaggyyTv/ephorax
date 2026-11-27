# 11 · Notifiche e job

Ogni notifica è una riga in `notifications` (`kind`, `payload`). L'Edge Function `push` la invia al telefono. Testi in `packages/shared/i18n/{it,en}.json` sotto `notifications.<kind>.title` e `.body`, con segnaposto `{{nome}}`.

Toccare la notifica apre il **deep link** indicato (schema `ephorax://`).

| `kind` | Destinatari | Titolo (it) | Testo (it) | Deep link | Priorità |
|---|---|---|---|---|---|
| `shift_assigned` | assegnati | Nuovo turno | {{project}}, {{day}} {{start}} | `turni/{shift_id}` | normale |
| `shift_changed` | assegnati prima e dopo | Turno modificato | {{project}}, {{day}}: {{change}} | `turni/{shift_id}` | normale |
| `shift_deleted` | assegnati | Turno rimosso | {{project}}, {{day}} {{start}} | `turni` | normale |
| `service_opened` | assegnati non TL | Servizio aperto | {{tl}} ha aperto {{project}}. Puoi timbrare | `timbra` | alta |
| `out_of_zone` | TL del turno | Timbratura fuori zona | {{name}} ha timbrato a {{distance}} m su {{project}} | `servizio` | alta |
| `end_requested` | TL (o admin) | Richiesta di fine turno | {{name}} chiede di terminare su {{project}} | `servizio` | alta |
| `end_confirmed` | operatore | Fine turno confermata | Il report del turno è pronto | `timbra` | normale |
| `end_denied` | operatore | Resta in servizio | Il team leader ti chiede di restare in servizio | `timbra` | alta |
| `tl_transferred` | nuovo TL, admin | Sei il team leader | {{from}} ti ha passato {{project}} | `servizio` | alta |
| `overtime_reminder` | TL e chi è in servizio | Hai finito? | {{project}} doveva finire alle {{end}} | `timbra` / `servizio` | alta |
| `clock_skew` | admin | Orario del telefono anomalo | {{name}}: scarto di {{minutes}} minuti | admin `ore` | normale |
| `swap_requested` | destinatario | Richiesta di cambio turno | {{from}} ti chiede di prendere {{project}}, {{day}} | `turni/{shift_id}` | normale |
| `swap_applied` | richiedente, TL, admin | Cambio applicato | {{project}} {{day}}: {{from}} → {{to}} | `turni/{shift_id}` | normale |
| `swap_declined` / `swap_blocked` | richiedente | Cambio rifiutato / non possibile | {{to}} ha rifiutato / {{reasons}} | `turni/{shift_id}` | normale |
| `leave_requested` | admin | Richiesta di ferie | {{name}}: {{from}} - {{to}} | `approva` / admin `ferie` | normale |
| `leave_decided` | operatore | Ferie approvate / rifiutate | {{from}} - {{to}} | `turni` | normale |
| `expense_report_sent` | admin | Nota spese inviata | {{name}}: {{total}} | `approva` / admin `spese` | normale |
| `expense_report_decided` | operatore | Nota spese approvata / rifiutata | {{approved}} di {{total}} / Motivo: {{reason}} | `spese` | normale |
| `expense_nudge` | operatore | Invia la nota spese | {{admin}} ti chiede di inviare la nota di {{month}} | `spese` | normale |
| `expense_reminder` | operatore | Nota spese di {{month}} | Hai {{count}} spese da inviare | `spese` | normale |
| `cert_expiring` | operatore, admin | Certificazione in scadenza | {{cert}} di {{name}} scade il {{date}} | `altro/certificazioni` / admin `operatori/{id}` | normale |
| `sos` | TL del turno, tutti gli admin | SOS | {{name}} ha chiesto aiuto. Tocca per la posizione | `sos/{sos_id}` | **critica**: suono di allarme, ignora il silenzioso dove il sistema lo consente |
| `chat_message` | membri del canale tranne l'autore | {{channel}} | {{author}}: {{text}} (max 100 caratteri) | `chat/{channel_id}` | normale |

Regole:
- Nessuna notifica a chi ha fatto l'azione.
- `chat_message` non crea righe in `notifications` (troppe): il trigger chiama direttamente `push`. Niente push se l'utente ha la chat aperta (presenza Realtime).
- Il badge della scheda **Servizio** = fuori zona non risolti + richieste di fine in attesa sul turno corrente.
- Il badge della scheda **Approva** (admin) = ferie in attesa + note spese inviate.
- Nel pannello admin i badge nella barra laterale: Ferie (in attesa), Note spese (inviate).

## Job pianificati

| Job | Quando (ora di Roma) | Regola |
|---|---|---|
| Promemoria oltre la fine presunta | ogni 10 min | R-33 |
| Scadenza certificazioni | ogni giorno 08:00 | R-82 (30, 7, 0 giorni) |
| Sollecito nota spese | giorni 1, 2, 3 del mese alle 09:00 | R-77 |
| Scadenza cambi turno | ogni 10 min | `pending` su turni iniziati → `cancelled` |
| Conservazione | il 1° del mese 03:00 | R-95 |
