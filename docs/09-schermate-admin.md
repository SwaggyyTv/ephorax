# 09 · Schermate del pannello admin (Mac e Windows, browser)

Codici `A-xx`. Riferimento visivo: tavola "Mac e Windows · Calendario admin" del canvas e il mockup con "Chi sei: Admin", "Dispositivo: Windows / Mac".

## Struttura comune

- Larghezza minima supportata 1024 px. Sotto i 1024 px la barra laterale diventa un menu a scomparsa (icona in alto a sinistra).
- **Barra laterale** (sfondo `surface-2`, 240 px): logo Ephorax; voci con icona: Calendario, Operatori, Cani e binomi, Ferie (badge), Ore, Note spese (badge), Report, Registro; in basso Impostazioni (solo admin), avatar con nome e ruolo, **Esci**. Voce attiva: sfondo `fill`, testo `ink`, peso 500.
- **Contenuto**: padding 28 × 32 px. Intestazione con sottotitolo grigio e titolo 30 px peso 700, azioni a destra.
- Pulsante principale sempre una pillola nera; secondari grigi; distruttivi testo rosso.
- Ogni azione che cambia dati: se la sessione non è `aal2` (MFA scaduta), il pannello chiede di nuovo il codice.
- Scorciatoie: `N` nuovo turno (Calendario), `←` `→` settimana, `T` oggi, `Esc` chiude pannelli e modali.
- Il pannello è un **sito statico** (D-26): ogni pagina legge da Supabase dal browser, con la sessione dell'admin. Non ci sono rotte dinamiche: le pagine di un elemento prendono l'id dall'indirizzo, es. `/operatori/scheda?id={id}&tab=ore`. Il controllo d'accesso vero resta nel database (RLS e `is_admin()`), non nelle pagine.

Banner di R-79 (spazio in esaurimento): in cima a ogni pagina del pannello, a ogni apertura, chiudibile con la X fino all'apertura successiva.

## A-01 Login
Come M-01. Se il profilo è `operator`: "Il pannello è riservato agli admin. Usa l'app sul telefono." e logout. Admin: verifica MFA TOTP obbligatoria (al primo accesso, configurazione con QR code) (vedi `15-sicurezza-e-privacy.md`).

## A-02 Calendario
Intestazione: sottotitolo "23 - 29 novembre 2026", titolo **Calendario**. Azioni: controllo segmentato **Per operatore** / **Settimana**; ‹ **Oggi** ›; chip "{n} avvisi" ambra o "Nessun avviso" verde; **Nuovo turno**.
Legenda progetti: pallino colore + nome.

**Vista Per operatore**: griglia con colonna Operatore (nome, "K9", "admin") e 7 giorni. Cella: blocchetti `07:30-19:30 VIP-A · Max` con sfondo tinta del progetto; ferie approvate come blocchetto rosso chiaro "ferie"; avviso con "!" e bordo ambra; training tratteggiato. Clic su blocchetto → pannello dettaglio (A-03). Clic su cella vuota → editor con quell'operatore e quel giorno.

**Vista Settimana**: colonna ore 00–24 (28 px per ora, scorrimento verticale, all'apertura posizionata sulle 05:00) e 7 colonne giorno. Eventi posizionati per orario, affiancati se sovrapposti (algoritmo a corsie del mockup, `layoutDay`). Evento: nome progetto in grassetto, `07:30–19:30`, nomi se l'altezza lo consente; turno oltre la mezzanotte con "→" e continuazione "↳" il giorno dopo. Oggi: numero del giorno in cerchio rosso, linea rossa sottile sull'ora attuale. Evento selezionato: sfondo pieno del colore progetto, testo bianco. Clic su spazio vuoto → editor con l'ora cliccata e durata 8 h.

Colori evento (sfondo / testo): blu `#E6EEF8 / #1F4470`, viola `#ECE9F6 / #3D3470`, rosa `#F7E9EF / #7A2448`, sabbia `#F4EEE3 / #6B4A18`, salvia `#E7F0E5 / #2F5527`.

**Pannello a destra** (320 px, sfondo `surface-2`, raggio 22):
- nessuna selezione: "Notifiche" (ultime 6) e "Come si legge";
- turno selezionato → A-03;
- editor → A-04.

## A-03 Dettaglio turno (pannello)
Stato in alto ("In corso" verde / "Programmato" / "Concluso"), titolo progetto 24 px, `Giovedì · 07:30 → aperto`, "Hotel Principe · raggio 150 m". Chip: Operativo/Training, Aperto con durata presunta, K9, "{n} avvisi". Lista raggruppata: persona · ruolo (TL, cane) · orario di entrata o "Non ancora" / "fuori zona" in ambra. Note. Report del team leader. **Transizioni**: cronologia R-90. Azioni: **Modifica** (nero), **Rimuovi** (testo rosso, conferma).

## A-04 Editor turno (pannello)
Stessi campi e regole di M-24. Salvataggio con avvisi: modale "Salvare con {n} avvisi? Verrà registrato che hai forzato." **Salva comunque** / **Annulla**. Se un altro ha modificato il turno nel frattempo (`STALE`): "Il turno è stato modificato da {nome}. Ricarica per vedere le modifiche." con **Ricarica**.

## A-05 Operatori
Tabella: Nome (+ chip Non attivo), Ruolo, K9, Cane ("Max (personale)", "Cani del pool", "-"), Certificazioni (chip: verde senza scadenza, grigio valida, ambra "scade 30/11", rosso "scaduto"). Riga cliccabile → A-06. La colonna Nome mostra il nome completo (D-64.2 N2). Azione **Nuovo operatore** (solo admin) → modale con Nome, Cognome (D-64.2), Email, Telefono, Ruolo di sistema, "Lavora sui turni", K9 → Edge Function `invite-user`.

## A-06 Scheda operatore
Indirizzo `/operatori/scheda?id={id}`. "‹ Operatori" (oppure "‹ Report" se aperta dal Report: il ritorno va al Report). Titolo col nome completo (D-64.2 N2), chip Attivo/Non attivo, K9. Schede: **Scheda · Turni · Ore e report · Spese · Ferie**.
- Scheda: Dati (Nome, Cognome, Nome in codice "Facoltativo. Se c'è, nell'app si vede al posto di \"Cognome N.\"" con "Nell'app: {nome}" (D-64.2), Telefono, Ruolo di sistema, Lavora sui turni, Operatore K9, Cane personale con select "Nessuno, usa i cani del pool" + cani liberi, Attivo "se tolto, sparisce dalla pianificazione e perde subito l'accesso" → `set-user-active`). Sulla propria scheda Attivo e Ruolo di sistema non si cambiano, e non si può togliere l'ultimo admin attivo ("Deve restare almeno un admin attivo", `LAST_ADMIN`); Certificazioni e scadenze (checkbox posseduta + data). "Operatore K9" e la certificazione K9 sono lo stesso dato (trigger `sync_is_k9`). Salvataggio al cambio campo, ogni modifica nel registro (`master.updated`).
- Disattivare chi ha turni futuri: avviso "Ha {n} turni in programma: toglilo dai turni o assegna un sostituto." I turni non si toccano da soli.
- Turni: tabella Giorno, Progetto, Orario, Ruolo, Cane, **Apri** (→ Calendario settimana con quel turno selezionato).
- Ore e report: riquadri totale e per progetto, tabella Giorno, Progetto, Previsto, Timbrato, Ore, Stato; **Esporta Excel**, **Esporta PDF**.
- Spese: riquadri totale e stato della nota, tabella righe, **Apri la nota e decidi** se inviata.
- Ferie: tabella Periodo, Nota, Stato.

## A-07 Cani e binomi
Griglia di card: nome, chip Personale / Pool, "Antidroga · Patrol · Protezione", conduttore principale o conduttori, select **Stato** (R-80), turni futuri, avviso "Attenzione: {n} turni con un cane non disponibile". **Nuovo cane** → modale (nome, proprietà, proprietario se personale, olfattiva, patrol, protezione).

## A-08 Ferie
Tabella: Operatore, Periodo, Nota, Turni in quei giorni, Stato (anche "Annullata", con chi e il motivo), azioni **Approva** / **Rifiuta** per le richieste in attesa (solo admin, non sulle proprie: "Serve un altro admin"). Per le ferie approvate non ancora finite: **Annulla** (testo rosso) → modale "Annullare le ferie di {nome} dal {dal} al {al}? Viene avvisato con il motivo." con campo Motivo obbligatorio → `revoke_leave` (R-52, D-16). Filtro: In attesa / Approvate / Tutte.

## A-09 Ore
Intestazione con chip "Novembre aperto" (verde) / "Novembre chiuso" (rosso) e **Chiudi novembre** / **Riapri mese** (modale con motivo). Selettore mese.
Riquadri: Ore totali in elenco, Fuori zona da verificare, Correzioni nel registro, Servizi mai aperti (turni passati senza nessuna entrata, `06`).
Filtri: Operatore, Progetto, Giorno (o intervallo), Stato (Tutti, Fuori zona da verificare, In corso, Fine richiesta, Corrette, Chiuse dal team leader, Orario telefono anomalo, Servizio mai aperto), **Azzera filtri**, "{n} di {tot} timbrature". I filtri finiscono nell'URL (`?op=&project=&day=&status=`).
Tabella: Operatore, Progetto, Giorno, Previsto, Timbrato, Ore, Stato (chip In corso, Fine richiesta, Fuori zona, Corretta, Chiusa dal TL, Orario telefono anomalo, Servizio mai aperto in grigio con Timbrato "—"), **Correggi** (modale R-40), **Conferma fine** per le richieste in attesa (R-30). Mese chiuso: niente Correggi e testo "Il mese è chiuso: le ore non si modificano. Riaprirlo richiede un motivo e finisce nel registro."

## A-10 Note spese
Intestazione "Note spese di {mese}" (solo note inviate: le bozze non si vedono, D-68; nel dettaglio di una nota inviata il link "PDF della nota inviata"), **Esporta Excel**, **Esporta PDF**. Scheda **Archivio** (R-78): per ogni mese, note approvate con stato dell'archivio: Da generare (con **Genera**, se la generazione automatica non è riuscita), Pronto, Scaricato, Con backup, Spazio liberato. Poi spazio occupato dalle foto, **Scarica tutti i PDF (ZIP)** (lo ZIP lo crea il browser, R-78) e **Ho salvato l'archivio, libera lo spazio**: attivo solo se i PDF del mese sono stati scaricati **e** copiati dal backup notturno, altrimenti disattivato con "In attesa del backup di stanotte"; conferma di R-78. In cima, quando serve, il banner di R-79. La propria nota si apre in sola lettura con "Serve un altro admin per decidere" (D-17). Riquadri: Da rimborsare agli operatori, Da fatturare al VIP, Note in attesa di approvazione. Tabella: Operatore, Stato, Spese, Totale, Da fatturare al VIP, azione ("Apri e decidi ›", **Sollecita invio**, "Apri ›"). Clic → modale con il dettaglio di M-26 (con anteprima scontrini a destra).

## A-11 Report
"Report ore per progetto". Periodo (mese corrente di default). Tabella Operatore × Progetto con ore nette, colonna Totale, riga "Totale progetto". Clic su una riga → A-06 scheda Ore e report, con ritorno al Report. **Esporta Excel**, **Esporta PDF** (`export-hours`). L'export di mesi interi resta nel registro (`hours.exported`): serve alla cancellazione automatica dopo 18 mesi, che salta i mesi non esportati (R-95).

## A-12 Registro
Elenco cronologico di `audit_log`: data e ora, testo (R-90). Filtri: tipo di azione, persona, periodo. Sola lettura.

## A-13 Impostazioni (solo admin)
Schede:
- **Progetti**: tabella e modale (Nome in codice, Tipo, Colore, Luogo, mappa per scegliere il punto, Raggio con cursore 25–2000 m, Attivo). La mappa è Leaflet con le tile di OpenStreetMap (D-25): clic per mettere il punto, cerchio del raggio che segue il cursore, campi Latitudine e Longitudine modificabili a mano, attribuzione "© OpenStreetMap" in basso. Niente ricerca di indirizzi: manderebbe il luogo del VIP a un servizio esterno. Il punto si mette con il clic o scrivendo le coordinate.
- **Tipi di progetto e requisiti**: tipo, operativo sì/no, certificazioni richieste.
- **Certificazioni**: codice, etichetta, ha scadenza. Nel primo rilascio si compila solo l'italiano (`label_it`); `label_en` prende lo stesso testo finché non arriva l'inglese (D-13).
- **Parametri**: i valori di `settings` modificabili (riposo minimo, promemoria, conservazione dati, giorno del riepilogo delle scadenze: menu Lunedì…Domenica, default Lunedì, D-59) con descrizione.
- **Utenti**: col nome completo, come A-05 (D-64.2); come A-05 ma con email, reinvio invito (`invite-user` con `resend`), disattivazione (`set-user-active`, non su sé stessi né sull'ultimo admin attivo) e, per gli admin, **Azzera verifica in due passaggi** (`reset-mfa`, non per sé stessi) con conferma "Al prossimo accesso {nome} dovrà configurare di nuovo l'app di autenticazione."
