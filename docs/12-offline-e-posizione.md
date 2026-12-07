# 12 · Offline e posizione

## Cosa funziona offline

| Azione | Offline | Come |
|---|---|---|
| Vedere i miei turni della settimana, colleghi, luogo | ✓ | cache TanStack Query persistita (AsyncStorage), aggiornata a ogni apertura online |
| Timbrare entrata, pausa, riprendi, fine turno (richiesta) | ✓ | coda locale |
| SOS | ✓ in coda | messaggio "SOS in coda: chiama il 112 se è un'emergenza" + pulsante che apre il telefono su 112 |
| Aggiungere una spesa | ✓ | coda locale, foto salvata nella cartella dell'app finché non è caricata |
| Annullare la richiesta di fine turno | — | richiede rete |
| Fine turno del TL (anche rimasto solo) | — | richiede rete, come le altre azioni del TL |
| Chat | sola lettura degli ultimi 50 messaggi | invio disabilitato: "Sei offline" |
| Azioni del TL (conferme, chiusure, trasferimento) | — | richiedono rete: pulsanti disabilitati con "Serve la connessione" |
| Tutto ciò che è admin | — | richiede rete |

Sulla PWA iPhone (D-02) vale tutto quanto sopra, con queste differenze: l'app si apre offline grazie al service worker; cache e coda stanno in IndexedDB; la foto dello scontrino in coda è un Blob in IndexedDB; il sincronizzatore gira solo con l'app aperta (niente sincronizzazione in background su iOS), quindi al ritorno della rete l'operatore deve aprire l'app: Timbra lo ricorda con "In coda: {n}. Apri l'app quando torna la rete."

Al primo avvio la PWA chiede lo storage persistente con `navigator.storage.persist()`, così il browser non cancella cache e coda quando lo spazio del telefono è poco. Se il browser lo nega, l'app funziona lo stesso: per questo la coda va svuotata appena c'è rete e il badge "In coda" resta visibile finché non è vuota.

## Coda locale

Tabella SQLite `outbox` in `apps/mobile/src/offline/db.ts`:

```sql
create table outbox (
  client_op_id text primary key,
  profile_id   text not null,        -- chi ha fatto l'azione: si invia solo con la sessione di quella persona
  shift_id     text,                 -- per scartare insieme le azioni dipendenti (regola 5)
  rpc          text not null,        -- 'punch_in','start_break','end_break','request_end','send_sos','add_expense'
  params       text not null,        -- JSON con device_at già valorizzato
  file_uri     text,                 -- foto scontrino locale, se c'è
  created_at   integer not null,     -- epoch ms
  attempts     integer not null default 0,
  last_error   text
);
create table failed_ops (            -- azioni rifiutate dal server, mostrate in rosso su Timbra / Spese
  client_op_id text primary key,
  rpc          text not null,
  params       text not null,
  error_code   text not null,
  failed_at    integer not null,
  seen         integer not null default 0
);
```

Regole:
1. Ogni azione della tabella sopra si scrive **prima** in `outbox`, poi si prova a inviarla. Anche online. Così un errore di rete a metà non perde niente.
2. Lo stato mostrato in app (timer, "in pausa", "fine richiesta") si calcola dalla cache del server **più** le azioni in coda (applicazione ottimistica).
3. Il sincronizzatore parte: all'avvio, al ritorno in primo piano, quando NetInfo segnala la rete, ogni 30 s se la coda non è vuota.
4. Invio in ordine di `created_at`, uno alla volta, solo le righe con `profile_id` = utente della sessione attuale. Prima di chiamare la RPC aggiunge `p_device_now = new Date()` e, se serve, rinnova il token di accesso. Le azioni che riguardano una timbratura usano `p_shift_id`, non l'id della timbratura (che offline non si conosce).
5. Esito:
   - ok, oppure risposta già salvata per quel `client_op_id` → cancella la riga;
   - errore di rete, 5xx, `NOT_AUTHENTICATED` per token scaduto → `attempts++`, ritenta (backoff 5 s, 15 s, 60 s, poi ogni 60 s);
   - `SERVICE_NOT_OPEN` dalla coda → ritenta come un errore di rete finché il turno è nella finestra R-20 (R-21), poi errore definitivo;
   - risposta `{ ok: false, error }` (rifiuto definitivo di un'azione dalla coda, `07` regola 8b) o altro errore di business (`P0001`) → toglie la riga **e le righe successive dello stesso `shift_id`** (dipendono da lei), salva tutto in `failed_ops`, mostra un solo riquadro rosso su Timbra: "Una timbratura non è stata accettata: {testo}. Avvisa il team leader." Con `ok: false` il server ha già avvisato admin e TL (`punch_rejected`) e scritto il registro. Con un errore sollevato (primo invio immediato con la rete, `p_offline = false`) nessuno viene avvisato: l'errore annulla tutta la transazione, ma chi ha premuto lo vede subito sul telefono. `p_offline = true` vale per ogni invio che non è il primo tentativo immediato: telefono senza rete alla pressione, oppure primo invio non riuscito.
6. Per `add_expense`: prima carica il file, poi chiama la RPC con lo stesso `expense_id`. Se l'upload è già avvenuto (409, il file esiste), prosegue.
7. **Cambio utente sullo stesso telefono**: non si esce con la coda piena senza conferma (M-01). Se comunque restano righe di un altro `profile_id`, non si inviano mai con la sessione nuova: si eliminano all'uscita.
8. La cache persistita e la coda contengono dati personali (orari, colleghi, posizione dell'entrata): stanno nella cartella privata dell'app e si cancellano all'uscita.
9. Badge sullo stato rete in Timbra: "In coda" con il numero di azioni non ancora inviate.

## Posizione

- Permesso richiesto **solo** "Mentre usi l'app" (iOS `NSLocationWhenInUseUsageDescription`, Android `ACCESS_FINE_LOCATION`). Mai il permesso in background (`ACCESS_BACKGROUND_LOCATION` bloccato). Unica eccezione, solo sull'APK: finché il proprio SOS è aperto la posizione dal vivo continua anche con l'app in secondo piano grazie al servizio SOS (S-7), con la notifica "Il tuo SOS è attivo." sempre visibile (D-69 S-8, D-72). Il servizio ha il tipo `location` da inizio turno (se il permesso c'è), perché un SOS dai tasti del volume parte a schermo spento (D-74); durante il turno la posizione non si legge, solo alla timbratura e a SOS aperto.
- Testo del permesso (it): "Ephorax usa la posizione quando timbri e, durante un tuo SOS, per far vedere dove sei a chi ti aiuta. Non ti segue durante il turno."
- Lettura: all'apertura di Timbra si avvia `watchPositionAsync` (precisione `High`, intervallo 5 s) per mostrare "In zona, a 12 m". Si ferma uscendo dalla schermata.
- Alla pressione di Inizia turno si usa l'ultima posizione se ha meno di 15 s, altrimenti `getCurrentPositionAsync` con timeout 8 s.
- Permesso negato: Timbra mostra "Posizione non disponibile. La timbratura sarà segnalata al team leader." e il pulsante resta attivo (finisce fuori zona, R-22).
- **Posizione simulata**: su Android, se `location.mocked === true`, la timbratura si invia con `p_mocked = true`: il server la segna `mock_location = true` e fuori zona; il TL la vede come "posizione simulata". Su iOS non è rilevabile.
- La posizione si salva solo sulla timbratura d'entrata e sull'SOS. Mai altrove.

## Orologio

- `device_at` = ora del telefono alla pressione. Con lo scarto misurato all'invio diventa l'orario ufficiale della timbratura (anche offline), dentro i limiti di R-26.
- All'invio il server confronta `device_now` con il suo orologio (R-26). Uno scarto oltre 5 minuti segnala la timbratura agli admin, ma non la blocca; l'orario viene comunque corretto dello scarto, così cambiare l'ora del telefono non sposta l'entrata.
