# 12 · Offline e posizione

## Cosa funziona offline

| Azione | Offline | Come |
|---|---|---|
| Vedere i miei turni della settimana, colleghi, luogo | ✓ | cache TanStack Query persistita (AsyncStorage), aggiornata a ogni apertura online |
| Timbrare entrata, pausa, riprendi, fine turno (richiesta) | ✓ | coda locale |
| SOS | ✓ in coda | messaggio "SOS in coda: chiama il 112 se è un'emergenza" + pulsante che apre il telefono su 112 |
| Aggiungere una spesa | ✓ | coda locale, foto salvata nella cartella dell'app finché non è caricata |
| Chat | sola lettura degli ultimi 50 messaggi | invio disabilitato: "Sei offline" |
| Azioni del TL (conferme, chiusure, trasferimento) | — | richiedono rete: pulsanti disabilitati con "Serve la connessione" |
| Tutto ciò che è admin | — | richiede rete |

## Coda locale

Tabella SQLite `outbox` in `apps/mobile/src/offline/db.ts`:

```sql
create table outbox (
  client_op_id text primary key,
  rpc          text not null,        -- 'punch_in','start_break','end_break','request_end','send_sos','add_expense'
  params       text not null,        -- JSON con device_at già valorizzato
  file_uri     text,                 -- foto scontrino locale, se c'è
  created_at   integer not null,     -- epoch ms
  attempts     integer not null default 0,
  last_error   text
);
```

Regole:
1. Ogni azione della tabella sopra si scrive **prima** in `outbox`, poi si prova a inviarla. Anche online. Così un errore di rete a metà non perde niente.
2. Lo stato mostrato in app (timer, "in pausa", "fine richiesta") si calcola dalla cache del server **più** le azioni in coda (applicazione ottimistica).
3. Il sincronizzatore parte: all'avvio, al ritorno in primo piano, quando NetInfo segnala la rete, ogni 30 s se la coda non è vuota.
4. Invio in ordine di `created_at`, uno alla volta. Prima di chiamare la RPC aggiunge `p_device_now = new Date()`.
5. Esito:
   - ok → cancella la riga;
   - errore di rete o 5xx → `attempts++`, ritenta (backoff 5 s, 15 s, 60 s, poi ogni 60 s);
   - errore di business (`P0001`) → toglie la riga, salva l'errore in `failed_ops`, mostra un riquadro rosso su Timbra: "Una timbratura non è stata accettata: {testo}. Avvisa il team leader."
6. Per `add_expense`: prima carica il file, poi chiama la RPC con lo stesso `expense_id`. Se l'upload è già avvenuto (409), prosegue.
7. Badge sullo stato rete in Timbra: "In coda" con il numero di azioni non ancora inviate.

## Posizione

- Permesso richiesto **solo** "Mentre usi l'app" (iOS `NSLocationWhenInUseUsageDescription`, Android `ACCESS_FINE_LOCATION`). Mai background.
- Testo del permesso (it): "Ephorax usa la posizione solo quando timbri o invii un SOS, per verificare che tu sia sul punto di servizio. Non ti segue mai."
- Lettura: all'apertura di Timbra si avvia `watchPositionAsync` (precisione `High`, intervallo 5 s) per mostrare "In zona, a 12 m". Si ferma uscendo dalla schermata.
- Alla pressione di Inizia turno si usa l'ultima posizione se ha meno di 15 s, altrimenti `getCurrentPositionAsync` con timeout 8 s.
- Permesso negato: Timbra mostra "Posizione non disponibile. La timbratura sarà segnalata al team leader." e il pulsante resta attivo (finisce fuori zona, R-22).
- **Posizione simulata**: su Android, se `location.mocked === true`, la timbratura si invia con `out_of_zone = true` e nota `mock_location` nel payload; il TL la vede come fuori zona. Su iOS non è rilevabile.
- La posizione si salva solo sulla timbratura d'entrata e sull'SOS. Mai altrove.

## Orologio

- `device_at` = ora del telefono alla pressione. È l'orario ufficiale della timbratura (anche offline).
- All'invio il server confronta `device_now` con il suo orologio (R-26). Uno scarto oltre 5 minuti segnala la timbratura agli admin, ma non la blocca.
