# 11 · Notifiche e job

Ogni notifica è una riga in `notifications` (`kind`, `payload`). L'Edge Function `push` la invia al telefono: Expo Push su Android, Web Push sulla PWA iPhone (D-02). Sulla PWA arrivano solo se è installata sulla schermata Home con il permesso dato, e `sos` è una notifica normale con suono (niente allarme in silenzioso). Per questo, sulla PWA, chi non ha dato il permesso vede in Timbra un riquadro rosso fisso "Notifiche spente: non riceverai SOS e conferme del team leader" con **Attiva**. Testi in `packages/shared/i18n/it.json` (l'inglese dopo il primo rilascio, D-13) sotto `notifications.<kind>.title` e `.body`, con segnaposto `{{nome}}`.

Toccare la notifica apre il **deep link** indicato. Il percorso è lo stesso, cambia come si apre:
- APK Android: `ephorax://{percorso}`;
- PWA iPhone: `ephorax://` non esiste. La push porta `data.url` = indirizzo della PWA + `/{percorso}`, e il service worker al tocco mette in primo piano la PWA (`clients.matchAll` + `focus`) o la apre su quell'indirizzo (`clients.openWindow`). Perché un indirizzo come `/turni/{id}` apra l'app e non un errore, la PWA è esportata come applicazione a pagina singola e il Worker risponde con `index.html` a ogni percorso sconosciuto (`02`);
- sulla PWA ogni push deve mostrare una notifica (`showNotification`): iOS revoca l'iscrizione a chi riceve push senza mostrarle, quindi niente push "silenziose" per aggiornare dati.

| `kind` | Destinatari | Titolo (it) | Testo (it) | Deep link | Priorità |
|---|---|---|---|---|---|
| `shift_assigned` | assegnati | Nuovo turno | {{project}}, {{day}} {{start}} | `turni/{shift_id}` | normale |
| `shift_changed` | assegnati prima e dopo | Turno modificato | {{project}}, {{day}}: {{change}} | `turni/{shift_id}` | normale |
| `shift_deleted` | assegnati | Turno rimosso | {{project}}, {{day}} {{start}} | `turni` | normale |
| `service_opened` | assegnati non TL | Servizio aperto | {{tl}} ha aperto {{project}}. Puoi timbrare | `timbra` | alta |
| `out_of_zone` | TL del turno (admin se è il TL stesso) | Timbratura fuori zona | {{name}} ha timbrato a {{distance}} m su {{project}} | `servizio` / admin `ore` | alta |
| `end_requested` | TL (o admin) | Richiesta di fine turno | {{name}} chiede di terminare su {{project}} | `servizio` | alta |
| `end_confirmed` | operatore | Fine turno confermata | Il report del turno è pronto | `timbra` | normale |
| `end_denied` | operatore | Resta in servizio | Il team leader ti chiede di restare in servizio | `timbra` | alta |
| `tl_transferred` | nuovo TL, admin | Sei il team leader | {{from}} ti ha passato {{project}} | `servizio` | alta |
| `overtime_reminder` | TL e chi è in servizio | Hai finito? | {{project}} doveva finire alle {{end}} | `timbra` / `servizio` | alta |
| `clock_skew` | admin | Orario del telefono anomalo | {{name}}: scarto di {{minutes}} minuti | admin `ore` | normale |
| `swap_requested` | destinatario | Richiesta di cambio turno | {{from}} ti chiede di prendere {{project}}, {{day}} | `turni/{shift_id}` | normale |
| `swap_applied` | richiedente, TL, admin | Cambio applicato | {{project}} {{day}}: {{from}} → {{to}} | `turni/{shift_id}` | normale |
| `swap_declined` / `swap_blocked` | richiedente | Cambio rifiutato / non possibile | {{to}} ha rifiutato / {{reasons}} | `turni/{shift_id}` | normale |
| `swap_cancelled` | richiedente e destinatario | Cambio annullato | {{project}} {{day}}: il turno è cambiato o è iniziato | `turni` | normale |
| `punch_rejected` | admin, TL | Timbratura non accettata | {{name}}: {{reason}} | admin `ore` | normale |
| `expense_late` | admin | Spesa dopo l'invio | {{name}} ha una spesa di {{month}} arrivata dopo l'invio della nota | admin `spese` | normale |
| `leave_requested` | admin | Richiesta di ferie | {{name}}: {{from}} - {{to}} | `approva` / admin `ferie` | normale |
| `leave_decided` | operatore | Ferie approvate / rifiutate | {{from}} - {{to}} | `turni` | normale |
| `leave_revoked` | operatore | Ferie annullate | {{from}} - {{to}}, annullate da {{admin}}: {{reason}} | `turni` | alta |
| `expense_report_sent` | admin | Nota spese inviata | {{name}}: {{total}} | `approva` / admin `spese` | normale |
| `expense_report_decided` | operatore | Nota spese approvata / rifiutata | {{approved}} di {{total}} / Motivo: {{reason}} | `spese` | normale |
| `expense_nudge` | operatore | Invia la nota spese | {{admin}} ti chiede di inviare la nota di {{month}} | `spese` | normale |
| `expense_reminder` | operatore | Nota spese di {{month}} | Hai {{count}} spese da inviare | `spese` | normale |
| `cert_expiring` | operatore | Certificazione in scadenza | {{cert}} di {{name}} scade il {{date}} | `altro/certificazioni` / admin `operatori/{id}` | normale |
| `cert_expiring_summary` | admin, una volta a settimana (D-59) | Certificazioni in scadenza | {{count}} scadenze nei prossimi {{days}} giorni | admin `operatori` | normale, **senza suono** (Android canale `quiet`, PWA `silent`) |
| `sos` | tutti gli operatori in servizio, il TL del turno, tutti gli admin (mai chi lo manda; D-69) | SOS | {{name}} ha chiesto aiuto. Tocca per la posizione (in ritardo: "inviato alle {{time}}") | `sos/{sos_id}` | **critica**: suono di allarme, ignora il silenzioso dove il sistema lo consente (iOS: serve l'entitlement Critical Alerts, D-20) |
| `sos_low` | se chi lo manda è fuori turno: gli operatori fuori servizio (D-69) | SOS | {{name}} ha chiesto aiuto. Tocca per la posizione | `sos/{sos_id}` | normale |
| `sos_resolved` | chi ha mandato l'SOS (se non l'ha chiuso lui) e gli altri destinatari, non chi lo chiude (D-69 S-6) | SOS chiuso | {{actor}} ha chiuso l'SOS di {{name}} (a chi l'ha mandato: "{{actor}} ha chiuso il tuo SOS") | `sos/{sos_id}` | alta |
| `storage_low` | admin | Spazio quasi finito | Restano circa {{days}} giorni: scarica gli archivi e libera lo spazio | admin `spese` (Archivio) | normale |
| `retention_blocked` | admin | Ore da esportare | Le ore di {{month}} non sono state esportate: esportale prima della cancellazione automatica (R-95) | admin `ore` | normale |
| `backup_missing` | admin | Backup non riuscito | Nessun backup riuscito da {{hours}} ore. Controlla il job di backup su GitHub | nessuno | alta |
| `chat_message` | membri del canale tranne l'autore | {{channel}} | {{author}}: {{text}} (max 100 caratteri) | `chat/{channel_id}` | normale |

Regole:
- Nessuna notifica a chi ha fatto l'azione.
- `chat_message` non crea righe in `notifications` (troppe): il trigger chiama direttamente `push` (con lo stesso header segreto). Destinatari: chi passa `is_channel_member`, tranne l'autore. Niente push a chi ha il canale aperto: `chat_members.last_seen_at` meno di 60 s fa (`mark_channel_read`). La presenza Realtime non è leggibile da una Edge Function.
- Il testo della notifica sulla schermata bloccata: per `chat_message` e `sos` mostra il nome in codice del progetto, mai luoghi o indirizzi.
- Il badge della scheda **Servizio** = fuori zona non risolti + richieste di fine in attesa sul turno corrente.
- Il badge della scheda **Approva** (admin) = ferie in attesa + note spese inviate.
- Nel pannello admin i badge nella barra laterale: Ferie (in attesa), Note spese (inviate).

## Job pianificati

Sono funzioni SQL chiamate da pg_cron, con `job_runs` per non ripetersi (vedi `07`).

| Job | Quando (ora di Roma) | Regola |
|---|---|---|
| Promemoria oltre la fine presunta | ogni 10 min | R-33 |
| Richiesta di fine non confermata | ogni 10 min, ripete ogni 30 min | R-30, D-09 |
| Scadenza certificazioni | ogni giorno 08:00 | R-82 (30, 7, 0 giorni all'operatore; agli admin il riepilogo nel giorno di `cert_summary_weekday`, D-59) |
| Sollecito nota spese | giorni 1, 2, 3 del mese alle 09:00 | R-77 |
| Scadenza cambi turno | ogni 10 min | `pending` su turni iniziati → `cancelled` |
| Conservazione | il 1° del mese, 03:00 UTC | R-95: solo mesi chiusi ed esportati, altrimenti `retention_blocked` |
| Pulizia | ogni giorno | `client_ops` dopo 30 giorni, notifiche dopo `notification_keep_days` (90) |
| Spazio usato | ogni giorno, 04:00 UTC | R-79, `storage_low` |
| Controllo del backup | ogni giorno alle 10:00 | `backup_missing` se il backup notturno non riesce da 36 ore (`15`) |
