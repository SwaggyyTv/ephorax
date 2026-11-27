# 09 · Schermate del pannello admin (Mac e Windows, browser)

Codici `A-xx`. Riferimento visivo: tavola "Mac e Windows · Calendario admin" del canvas e il mockup con "Chi sei: Admin", "Dispositivo: Windows / Mac".

## Struttura comune

- Larghezza minima supportata 1024 px. Sotto i 1024 px la barra laterale diventa un menu a scomparsa (icona in alto a sinistra).
- **Barra laterale** (sfondo `surface-2`, 240 px): logo Ephorax; voci con icona: Calendario, Operatori, Cani e binomi, Ferie (badge), Ore, Note spese (badge), Report, Registro; in basso Impostazioni (solo admin), avatar con nome e ruolo, **Esci**. Voce attiva: sfondo `fill`, testo `ink`, peso 500.
- **Contenuto**: padding 28 × 32 px. Intestazione con sottotitolo grigio e titolo 30 px peso 700, azioni a destra.
- Pulsante principale sempre una pillola nera; secondari grigi; distruttivi testo rosso.
- Planner: non vede Note spese, Registro, Impostazioni; in Ore non vede Correggi e Chiudi mese.
- Scorciatoie: `N` nuovo turno (Calendario), `←` `→` settimana, `T` oggi, `Esc` chiude pannelli e modali.

## A-01 Login
Come M-01. Se il profilo è `operator`: "Il pannello è riservato agli admin. Usa l'app sul telefono." e logout. Admin e planner: verifica MFA TOTP obbligatoria (al primo accesso, configurazione con QR code) (vedi `15-sicurezza-e-privacy.md`).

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
Stessi campi e regole di M-24. Salvataggio con avvisi: modale "Salvare con {n} avvisi? Verrà registrato che hai forzato." **Salva comunque** / **Annulla**.

## A-05 Operatori
Tabella: Nome (+ chip Non attivo), Ruolo, K9, Cane ("Max (personale)", "Cani del pool", "-"), Certificazioni (chip: verde senza scadenza, grigio valida, ambra "scade 30/11", rosso "scaduto"). Riga cliccabile → A-06. Azione **Nuovo operatore** (solo admin) → modale con Nome, Email, Telefono, Ruolo di sistema, "Lavora sui turni", K9 → `admin_create_user`.

## A-06 Scheda operatore
"‹ Operatori" (oppure "‹ Report" se aperta dal Report: il ritorno va al Report). Titolo nome, chip Attivo/Non attivo, K9. Schede: **Scheda · Turni · Ore e report · Spese · Ferie**.
- Scheda: Dati (Nome, Telefono, Ruolo di sistema, Lavora sui turni, Operatore K9, Cane personale con select "Nessuno, usa i cani del pool" + cani liberi, Attivo "se tolto, sparisce dalla pianificazione"); Certificazioni e scadenze (checkbox posseduta + data). Salvataggio al cambio campo.
- Turni: tabella Giorno, Progetto, Orario, Ruolo, Cane, **Apri** (→ Calendario settimana con quel turno selezionato).
- Ore e report: riquadri totale e per progetto, tabella Giorno, Progetto, Previsto, Timbrato, Ore, Stato; **Esporta Excel**, **Esporta PDF**.
- Spese: riquadri totale e stato della nota, tabella righe, **Apri la nota e decidi** se inviata.
- Ferie: tabella Periodo, Nota, Stato.

## A-07 Cani e binomi
Griglia di card: nome, chip Personale / Pool, "Antidroga · Patrol · Protezione", conduttore principale o conduttori, select **Stato** (R-80), turni futuri, avviso "Attenzione: {n} turni con un cane non disponibile". **Nuovo cane** → modale (nome, proprietà, proprietario se personale, olfattiva, patrol, protezione).

## A-08 Ferie
Tabella: Operatore, Periodo, Nota, Turni in quei giorni, Stato, azioni **Approva** / **Rifiuta** per le richieste in attesa. Filtro: In attesa / Tutte.

## A-09 Ore
Intestazione con chip "Novembre aperto" (verde) / "Novembre chiuso" (rosso) e **Chiudi novembre** / **Riapri mese** (modale con motivo). Selettore mese.
Riquadri: Ore totali in elenco, Fuori zona da verificare, Correzioni nel registro.
Filtri: Operatore, Progetto, Giorno (o intervallo), Stato (Tutti, Fuori zona da verificare, In corso, Corrette, Chiuse dal team leader), **Azzera filtri**, "{n} di {tot} timbrature". I filtri finiscono nell'URL (`?op=&project=&day=&status=`).
Tabella: Operatore, Progetto, Giorno, Previsto, Timbrato, Ore, Stato (chip In corso, Fuori zona, Corretta, Chiusa dal TL, Orario telefono anomalo), **Correggi** (modale R-40). Mese chiuso: niente Correggi e testo "Il mese è chiuso: le ore non si modificano. Riaprirlo richiede un motivo e finisce nel registro."

## A-10 Note spese
Intestazione "Note spese di {mese}", **Sollecita chi non ha inviato** (ambra), **Esporta Excel**, **Esporta PDF**. Riquadri: Da rimborsare agli operatori, Da fatturare al VIP, Note in attesa di approvazione. Tabella: Operatore, Stato, Spese, Totale, Da fatturare al VIP, azione ("Apri e decidi ›", **Sollecita invio**, "Apri ›"). Clic → modale con il dettaglio di M-26 (con anteprima scontrini a destra).

## A-11 Report
"Report ore per progetto". Periodo (mese corrente di default). Tabella Operatore × Progetto con ore nette, colonna Totale, riga "Totale progetto". Clic su una riga → A-06 scheda Ore e report, con ritorno al Report. **Esporta Excel**, **Esporta PDF** (`export-hours`).

## A-12 Registro
Elenco cronologico di `audit_log`: data e ora, testo (R-90). Filtri: tipo di azione, persona, periodo. Sola lettura.

## A-13 Impostazioni (solo admin)
Schede:
- **Progetti**: tabella e modale (Nome in codice, Tipo, Colore, Luogo, mappa per scegliere il punto, Raggio con cursore 25–2000 m, Attivo).
- **Tipi di progetto e requisiti**: tipo, operativo sì/no, certificazioni richieste.
- **Certificazioni**: codice, etichette IT/EN, ha scadenza.
- **Parametri**: i valori di `settings` modificabili (riposo minimo, promemoria, conservazione dati) con descrizione.
- **Utenti**: come A-05 ma con email, reinvio invito, disattivazione.
