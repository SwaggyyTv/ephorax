# 08 · Schermate dell'app mobile

Ogni schermata ha un codice `M-xx`. Riferimento visivo: il mockup (`Ephorax Mockup.html`, scegli "Chi sei") e il canvas di design. Componenti e colori: `10-design-system.md`. Tutti i testi qui sotto vanno in i18n con la chiave indicata tra parentesi quadre quando serve.

Ogni lista ha tre stati obbligatori: **caricamento** (scheletri grigi, non spinner a tutta pagina), **vuoto** (testo indicato), **errore** (riquadro "Non riesco a caricare. Riprova" con pulsante).

---

## Navigazione

Barra in basso con 5 schede, icona sopra ed etichetta sotto (vedi `10-design-system.md`, Tab bar).

| Chi | Schede |
|---|---|
| Operatore | Turni · Timbra · Spese · Chat · Altro |
| Team leader del turno corrente | Turni · **Servizio** · Timbra · Chat · Altro (le spese vanno in Altro → La mia nota spese) |
| Admin, sezione admin | **Pianifica** · **Approva** · **Ore** · Chat · Altro |
| Admin, sezione operatore | come Operatore (o Team leader se lo è) |
| Admin senza MFA verificata | come Operatore finché non inserisce il codice (M-01b). Un admin senza `works_shifts` non ha schede da operatore: resta su M-01b (`03`) |

"Team leader del turno corrente" = l'utente ha `is_team_leader` sul turno corrente (R-20) e il servizio non è `closed`.

Avvio dell'app:
1. non loggato → M-01 (admin poi M-01b). Sulla PWA, se l'app non è stata aperta da `pwa_inactivity_days` (30) giorni, esce da sola e mostra M-01 con "Per sicurezza, dopo 30 giorni senza aprire l'app devi accedere di nuovo." (`15`);
2. aperta da una notifica → la schermata del suo link (`11`), per l'SOS M-22b;
3. timbratura aperta → **Timbra** (R-27);
4. altrimenti → prima scheda.

Badge: Servizio (fuori zona + richieste di fine), Approva (ferie in attesa + note inviate). Rosso, numero bianco, sopra l'icona.

---

## M-00 Installazione su iPhone (solo PWA, D-02)
Se l'app è aperta in Safari e non dalla schermata Home: pagina "Installa Ephorax" con i passi illustrati (Condividi → Aggiungi alla schermata Home → apri dall'icona) e il testo "Serve per ricevere notifiche, SOS e conferme del team leader." Si può continuare senza installare (link "Continua nel browser"), ma le notifiche non funzionano. Dopo il primo accesso dall'icona, l'app chiede il permesso notifiche con un pulsante (Safari lo permette solo dopo un tocco).
Aperta da un telefono Android, la stessa pagina mostra invece **Scarica per Android** con il link dell'APK e i passi per permettere l'installazione (D-03).
Sull'APK Android, se la versione è sotto `settings.min_android_version`: foglio "C'è una nuova versione di Ephorax" con **Scarica** (link dell'APK), non si chiude.

## M-01 Login
- Logo (quadrato nero con E), "Ephorax".
- Campi Email, Password. Pulsante nero **Accedi**. Link "Password dimenticata?" → email di reset Supabase.
- Errore credenziali: "Email o password non corretti."
- Dopo il login: registra il token push (`register_push_token`), chiede il permesso notifiche con il testo "Ti avvisiamo per turni, conferme del team leader e SOS."
- Uscita (Altro → Esci): se la coda offline non è vuota, foglio "Hai {n} azioni non ancora inviate. Se esci adesso andranno perse." con **Resta** (nero) e **Esci comunque** (rosso). All'uscita: `unregister_push_token`, svuota la cache persistita, la coda e le foto in attesa.

## M-01b Codice di verifica (admin)
Al primo accesso alla sezione admin: "Inserisci il codice a 6 cifre dell'app di autenticazione." Se l'MFA non è ancora configurata, rimanda al pannello: "Configura la verifica in due passaggi dal pannello sul computer, poi torna qui." Senza codice l'app resta nella sezione operatore; un admin senza `works_shifts` vede solo **Esci**. Sotto, in piccolo: "Hai perso il telefono con l'app di autenticazione? Chiedi a un altro admin di azzerare la verifica." (`reset-mfa`, A-13).

## M-02 Turni (I miei turni)
Titolo grande **I miei turni**. In alto a destra: campanella con pallino se ci sono notifiche non lette → M-21.
- Riquadro ambra se ho un cambio in attesa: "Cambio in attesa. Hai chiesto a {nome} di prendere {progetto}, {giorno}." + **Annulla richiesta**.
- Riquadro se qualcuno mi chiede un cambio: "{nome} ti chiede di prendere {progetto}, {giorno} {ora}." + **Accetta** (nero) / **Rifiuta** (grigio). Tocco sul riquadro → M-03 di quel turno (lo vedo anche se non ci sono ancora assegnato).
- Lista dei turni da oggi in avanti (fino a 30 giorni), ordinati per inizio. Card:
  - riga 1: pallino colore progetto + nome progetto · a destra chip "Oggi" (scuro) o "Ven 27";
  - riga 2: `07:30 → 19:30` oppure `07:30 → aperto (presunto 19:30)`;
  - riga 3 (grigia): "Team leader: Bianchi G. · Con te: Polo M., Testa L." (nomi mostrati, D-64.2);
  - chip: "K9 · Max", "Training, non operativo", "Sei team leader"; a destra "Dettagli ›".
  - tocco → M-03.
- Card ferie: "Ferie" + chip In attesa (ambra) / Approvate (verde) / Rifiutate (rosso), date.
- Vuoto: "Nessun turno in programma."

## M-03 Scheda turno
Barra: "‹ Turni" (blu) a sinistra, chip di stato a destra: "Oggi", "In corso" (verde), "Concluso" (grigio), "Ven 27".
Blocchi, ognuno una card bianca con titoletto grigio maiuscolo:
1. Titolo progetto, `Gio 26 · 07:30 → aperto`. Testo: turno aperto → "Finisce quando il VIP ha finito. Durata presunta 12 h 00, fino alle 19:30." altrimenti "Durata 12 h 00." Chip: Richiede K9, Il tuo cane: Max, Sei team leader, Training.
2. **Cosa succede**: "Puoi timbrare entro {r} m dal punto di servizio"; se aperto "Quattro ore dopo la fine presunta ti chiediamo se hai finito"; "Il team leader può chiudere il turno per tutti"; se training "È training: conta come ore ma non è un servizio operativo".
3. **Dove**: nome del luogo, **schema del raggio** in SVG (non una mappa: cerchio tratteggiato nero del raggio, punto nero al centro, "raggio {r} m"), "Fuori da questo cerchio la timbratura viene segnalata al team leader." e il pulsante **Apri in Mappe** (D-25): apre Apple Mappe sulla PWA iPhone e Google Maps su Android con le coordinate del luogo. Nessuna libreria di mappe nell'app: react-native-maps non funziona sulla PWA.
4. **Il team**: righe con avatar (iniziali), nome, "(tu)", "· team leader", a destra "K9 · Zeus".
5. **Requisiti**: elenco; sotto "Per te: tutto in regola" (verde) oppure "Per te: {avviso}" (ambra) per ogni avviso R-11.
6. **La tua timbratura** (se esiste): `07:28 → in corso · 4 h 18`, "Entrata segnalata fuori zona" se serve.
7. **Note del turno**.
8. **Report del servizio** (se `tl_report_notes`).
9. **Cronologia**: righe "Gio 07:25 · Servizio aperto da Giulia" (R-90).
10. Pulsante nero **Chiedi cambio turno** (solo se assegnato e il turno non è iniziato) → M-04.
11. **Gestione**:
    - admin: card "Gestione del turno. Li vedi perché sei admin." con elenco delle possibilità e **Modifica turno** (→ M-24) / **Rimuovi turno** (rosso, conferma "Rimuovere il turno? Gli operatori vengono avvisati.");
    - TL di questo turno: card "Gestione del servizio. Li vedi perché sei il team leader di questo turno." con **Termina turno** (se iniziato), **Avvisi fuori zona (n)** → Servizio, **Chat del progetto**;
    - altri: "Solo gli admin e il team leader di questo turno possono gestirlo. Tu puoi chiedere un cambio turno."

## M-04 Foglio cambio turno
Foglio dal basso, titolo "Con chi cambi?", **Chiudi**. Sottotitolo `{progetto} · {giorno} {ora}` + "Questo turno richiede un binomio K9." se serve. Lista da `swap_candidates`:
- nome + chip K9;
- "Bloccato: {motivi}" rosso e pulsante **Scegli** disabilitato;
- "Attenzione: {avvisi}" ambra, **Scegli** attivo;
- "Idoneo" verde, **Scegli** attivo.
**Scegli** → `request_swap` → chiude e toast "Richiesta inviata a {nome}".

## M-05 Timbra
Titolo grande **Timbra**, sopra in piccolo maiuscolo la data "GIOVEDÌ 26 NOVEMBRE". Avatar con iniziali a destra (→ Altro).

Stato "nessun turno": card "Nessun turno adesso. Prossimo: {progetto}, {giorno} {ora}." oppure "Niente in programma." Il turno mostrato segue R-20: se ho una timbratura aperta, è sempre quel turno.

Card del turno (sempre, tocco → M-03): riga titolo progetto + stato a destra (pallino verde "In servizio", grigio "Non iniziato", ambra "In pausa"); righe Luogo, Orario, Team leader.

**Prima dell'entrata**
- Chip di zona: verde "In zona, a 12 m" / ambra "Fuori zona, a 480 m" / grigio "Posizione non disponibile". Sotto: "{luogo}, raggio {r} m".
- Se il servizio non è aperto e non sono TL: card ambra "Servizio non ancora aperto. Lo apre il team leader {nome}. Potrai timbrare subito dopo." e sotto, in piccolo, "Se il team leader è già arrivato ma è senza rete, il servizio si apre appena il suo telefono si collega." (R-21). Si sblocca da sola quando il TL apre (Realtime). Offline lo stato non è noto: il pulsante resta attivo e l'entrata segue R-21 (coda).
- Altrimenti pulsante grande rotondo nero (176 pt): **Inizia turno** oppure **Apri il servizio** (se TL), con l'ora sotto.
- Offline: "Sei offline: potrai timbrare lo stesso."
- Tocco con fuori zona → M-06.

**In servizio**
- Riquadri in alto, se presenti:
  - "Entrata segnalata fuori zona. Il team leader è stato avvisato e può correggerla." (ambra)
  - "In coda: {n} azioni. Partono appena torna la connessione." (ambra)
  - promemoria R-33 con **Termina ora** / **Sto ancora lavorando**
  - "Fine turno richiesta alle {ora}. In attesa che il team leader {nome} la confermi. Intanto il turno resta aperto." (ambra). Se il TL non è più in servizio: "In attesa della conferma di un admin."
  - "Una timbratura non è stata accettata: {testo}. Avvisa il team leader." (rosso, da `failed_ops`, con **Ho capito**)
  - notifica del TL (es. "Il team leader ti chiede di restare in servizio.")
- Timer grande `4:18` (peso 300, 76 pt, cifre tabellari), sotto "ore lavorate · pausa 0:30". Si aggiorna ogni 30 s.
- Riga: **Pausa** / **Riprendi** (pillola grigia) e **Fine turno** (pillola nera). Con richiesta in attesa: Pausa disabilitata, Fine turno diventa **Annulla richiesta** (grigio, richiede la rete). Per il TL, **Fine turno** richiede la rete (apre M-07 / M-10).
- Link blu **Aggiungi una spesa** → M-14.
- **SOS**: pillola rossa chiara a destra, si tiene premuto 2 s (M-22).

**Dopo l'uscita**
- Card verde "Turno concluso. 07:28 → 19:41 · 11 h 43" + "Fine turno confermata dal team leader" o "Chiuso dal team leader" + **Report del turno** → M-08.

## M-06 Foglio fuori zona
Titolo "Sei fuori dal punto di servizio". Testo "Sei a {d} m. Se continui, la timbratura viene segnalata al team leader e registrata nel log. Potrà essere corretta." **Timbra comunque** (nero, pieno) / **Annulla** (grigio).

## M-07 Foglio fine turno
- Operatore: titolo "Terminare il turno?", testo "{progetto} · {h} lavorate e {p} di pausa fino ad ora. La richiesta va al team leader, che deve confermarla. Il report arriva dopo la sua conferma." **Conferma fine turno** / **Annulla**.
- TL solo in servizio: titolo "Chiudere il servizio?", "Sei rimasto solo in servizio: il servizio finisce per tutti." **Conferma: chiudi il servizio**.
- TL con altri in servizio: M-10.

## M-08 Report (fine turno / fine servizio)
Foglio alto, titolo "Fine turno · {progetto}" o "Fine servizio · {progetto}".
- Solo per chi ha chiuso il servizio (`report_owner_id`, anche se qualcuno è rimasto in servizio, R-32): card **Report del servizio** (R-34) con durata, righe per persona `07:25 → 19:42 · 12 h 02 · pausa 0 h 30` (chi è ancora in servizio: "in servizio"), ore totali del team, spese del servizio, campo multiriga **Note e appunti del team leader** (segnaposto "Cosa è successo, cosa ricordare, richieste al cliente").
- Per tutti: card **Il mio report**: Ore lavorate, Ore di pausa, Soldi spesi, elenco spese.
- **Salva e chiudi** (nero) → `save_service_report` se il report è suo, poi chiude. Toast "Report del servizio salvato" / "Report salvato". Le note si possono completare dopo dalla scheda turno (M-03, blocco Report del servizio).

## M-09 Servizio (solo TL)
Titolo grande **Servizio**, sopra "{progetto} · sei il team leader". In alto a destra cerchio bianco con icona chat → chat del progetto.
- Se non aperto: card ambra "Servizio non ancora aperto. Lo apri timbrando l'arrivo dalla pagina Timbra."
- Numeri grandi sottili: `4/4` in servizio · `4:23` dall'apertura · `2` da gestire (ambra se > 0).
- Card per ogni fuori zona non risolto: pallino ambra, "{nome} fuori zona", "Entrata alle 07:31, a 480 m dal punto" (oppure "posizione non disponibile" / "posizione simulata"), **Era sul punto** (nero) / **Correggi arrivo** (grigio → M-12). Sotto in piccolo: "Era sul punto toglie il flag. Correggi arrivo cambia solo l'ora di arrivo reale." Il mio fuori zona compare senza pulsanti: "Lo verifica un admin."
- Card per ogni richiesta di fine: pallino nero, "{nome} chiede di terminare", "Alle 11:50 · 4 h 22 lavorate", **Conferma** / **Non ancora**.
- Card promemoria R-33 se serve.
- Titoletto TEAM e lista: nome, sotto "K9 Max · dalle 07:28", a destra stato colorato: In servizio (verde), Chiede fine (nero), Fuori zona (ambra), In pausa (grigio), Uscito 19:41 (grigio), Non ancora (ambra).
- Pulsante nero **Termina servizio** in fondo → M-07 / M-10.
- Aggiornamento in tempo reale (Realtime).

## M-10 Foglio "Come concludi il servizio?"
Testo "{progetto} · Sei il team leader e ci sono ancora {n} operatori in servizio."
- Card **Passa il ruolo di team leader**: "Tu finisci il turno, il servizio continua con il nuovo team leader." Select con chi è in servizio e **non** ha chiesto di finire (R-31). Se tutti hanno chiesto di finire, la card non compare. **Trasferisci e termina il mio turno** (nero) → `transfer_team_leader` → M-08 personale. Toast "Ora il team leader è {nome}".
- Card **Chiudi il servizio per tutti**: "Tutti selezionati, puoi togliere la spunta a chi resta." **Chiudi per tutti** → M-11.

## M-11 Foglio "Chiudi turno"
"{progetto} · Tutti selezionati. Togli la spunta a chi resta in servizio. Uscita alle {ora}." Righe con checkbox, nome, "In servizio dalle 07:28 · 4 h 18"; chi aveva chiesto di finire: "Uscita alle {ora della richiesta}". La mia riga è spuntata e bloccata ("Tu"). Se tolgo qualcuno, sotto: "Chi resta chiuderà con la conferma di un admin." Pulsante **Chiudi turno per {n}** (n aggiornato). → `close_service` → M-08 servizio. Toast "Turno chiuso per {n}. Gli altri restano in servizio."

## M-12 Modale "Correggi l'ora di arrivo"
"{nome} ha timbrato alle {ora}, fuori zona. Indica quando è arrivato davvero. Non cambia nient'altro." Campo ora "Arrivo reale". **Salva arrivo**. Errori: "L'arrivo non può essere nel futuro", "L'arrivo deve essere prima della prima pausa" (vincoli R-36).

## M-13 Spese (Nota spese del mese)
Titolo **Nota spese di novembre**.
- Card totale: `124,50 €` grande + chip stato (In compilazione ambra, Inviata grigio, Approvata verde, Rifiutata rosso). Sotto "{n} spese · di cui da fatturare al VIP {x}".
- Riquadro ambra per ogni nota in bozza con righe che si può già inviare (R-77, D-68): "Hai {n} spese di {mese} da inviare" + **Invia ora** (apre M-15 di quel mese).
- Rifiutata: card rossa "La nota è stata rifiutata" + motivo + **Correggi e reinvia**.
- Inviata: "Inviata {data}. Ora le righe non si modificano: aspetta la risposta."
- Bozza: pulsante grigio pieno **Aggiungi spesa** → M-14, testo "Raccogli le spese durante il mese. A fine mese invii la nota una sola volta."
- Righe: categoria, importo a destra, "{progetto} · {giorno}", chip Approvata/Rifiutata, "Da fatturare al VIP"; in bozza **Elimina** (blu, conferma).
- In fondo, in bozza: **Invia nota spese di novembre** (nero) → M-15. Prima dell'ultimo giorno del mese è disabilitato, con sotto "Potrai inviarla dal 30 novembre" (R-74).
- Spese rifiutate dal server dalla coda (es. nota già inviata): sezione "Non inviate" con la spesa e il messaggio di R-74.
- Vuoto: "Ancora nessuna spesa."
- Selettore mese in alto (‹ ottobre · novembre ›) per vedere i mesi passati in sola lettura.

## M-14 Foglio "Nuova spesa"
Come nel canvas (tavola Android · Nuova spesa):
- barra: **Annulla** (blu) · "Nuova spesa" · vuoto;
- importo grande centrato (`0,00 €`, peso 300, 56 pt, tastiera decimale);
- sotto: con turno attivo "{progetto} · turno in corso, collegato in automatico"; senza, select Progetto (progetti dei miei turni degli ultimi 31 giorni; se non ce ne sono: "Nessun progetto recente: chiedi al coordinatore");
- la data della spesa è oggi (data del telefono) e non si sceglie (R-70);
- categorie a pillole (selezionata nera): Carburante, Pasti, Taxi, Hotel, Parcheggio, Cane, Altro;
- riquadro grande **Fotografa lo scontrino** · "Obbligatorio" (apre fotocamera; tieni premuto per scegliere dalla galleria). Dopo lo scatto mostra la miniatura con **Rifai**;
- interruttore "Anticipata per il VIP" · "Va fatturata a lui";
- nota facoltativa;
- **Aggiungi alla nota di novembre** (disabilitato senza foto o importo, con sotto "Disponibile dopo la foto dello scontrino").

## M-15 Foglio "Invia la nota"
Riepilogo: Spese {n}, Totale, Da fatturare al VIP. "Dopo l'invio non potrai più modificare le righe, a meno che la nota venga rifiutata." **Invia al coordinatore**.

## M-16 Chat (elenco) e M-17 Canale
- Elenco card: nome canale, chip "Solo lettura" per Annunci, ultimo messaggio "Giulia: ...", ora, pallino se non letto.
- Canale: "‹ Chat" + nome. Bolle: le mie a destra nere con testo bianco, le altre grigie a sinistra, nome e ora sopra in piccolo. Campo "Scrivi un messaggio" + **Invia**. Annunci per non admin: "Solo gli admin scrivono negli annunci." Offline: campo disabilitato "Sei offline".

## M-18 Altro
Lista raggruppata:
- (solo admin che lavorano) **Sezione** con controllo segmentato Admin / Operatore + "Sei admin e anche operatore: scegli come usare l'app."
- (sezione admin) **Operatori** → M-28.
- **Chiedi ferie** → M-19.
- **Certificazioni** (e cane, se K9) → M-20.
- (TL o sezione admin) **La mia nota spese** → M-13.
- **Notifiche** → M-21.
- Card rossa chiara **SOS** "Avvisa team leader e admin con la tua posizione." + pulsante SOS (M-22).
- **Esci**.
- (Nessun selettore di lingua nel primo rilascio: solo italiano, D-13.)
- In fondo, grigio: "{nome} · {ruolo}" e versione dell'app.

## M-19 Chiedi ferie
"‹ Altro" · "Chiedi ferie". Campi Dal, Al (date picker, da oggi), Nota (facoltativa). **Invia richiesta**. "La richiesta va al coordinatore. Non ci sono saldi da gestire." Sotto: elenco delle mie richieste con stato e **Annulla** se in attesa. Sotto quelle approvate: "Per annullarle chiedi al coordinatore." (D-16, R-52). Quelle annullate da un admin: chip "Annullate" e il motivo.

## M-20 Certificazioni
Card per certificazione: nome, chip "Valida" (verde) / "In scadenza" (ambra, entro 30 g) / "Scaduta" (rosso), "Scade il {data}" o "Nessuna scadenza". Se K9 con cane personale: card "Il mio cane: Max · Antidroga · Patrol · Protezione · Operativo". Sola lettura.

## M-21 Notifiche
Lista delle notifiche (ultime 100), non lette in grassetto, tocco → deep link e segna letta. **Segna tutte come lette**.

## M-22c SOS con Non disturbare (solo APK; D-69 S-4)
Da Altro → **SOS con Non disturbare** (voce solo sull'APK). Card: "Perché un SOS ti avvisi anche con Non disturbare attivo, Ephorax deve avere l'accesso a Non disturbare." e i passi "1. Tocca Apri impostazioni.", "2. Nell'elenco tocca Ephorax e attiva l'accesso.", "3. Torna qui con il tasto indietro.". Pulsante **Apri impostazioni** → pagina di Android "Accesso a Non disturbare".

Durante il turno (timbratura aperta o turno in corso) l'APK tiene un servizio in primo piano con la notifica fissa "Ephorax: SOS pronto" (canale "SOS pronto", silenzioso; D-69 S-7). Fuori turno e all'uscita il servizio si ferma. Finché il proprio SOS è aperto il servizio resta acceso anche fuori turno e la notifica diventa "Il tuo SOS è attivo." con sotto "Chi ti aiuta vede dove sei.": la posizione dal vivo continua con l'app in secondo piano (D-69 S-8, D-72). A SOS chiuso torna "Ephorax: SOS pronto" (o si ferma, fuori turno).

Tasti del volume (D-69, D-74; solo APK): durante il turno, senza un SOS aperto, a schermo spento (telefono in tasca) 4 pressioni dei tasti del volume (su o giù, anche mescolati) entro 3 s mandano l'SOS, anche con l'app chiusa nelle recenti. È lo stesso invio del pulsante (posizione la migliore entro 5 s, `send_sos` dalla coda), con la vibrazione forte e nessun suono; dopo un invio i tasti non contano per 10 s. Con lo schermo acceso e Ephorax davanti, le 4 pressioni aprono a tutto schermo **"Stai attivando SOS"** con **Invia SOS** e **Annulla**: l'SOS parte con Invia SOS (Andrea 08/12/2026, per non mandarlo per sbaglio), oppure se con la schermata aperta le pressioni continuano (altre 4 entro 5 s: chi non può guardare lo schermo lo manda lo stesso); dopo Annulla i tasti non contano per 10 s. Con lo schermo acceso dentro un'altra app i tasti regolano il volume come sempre e l'SOS si manda con il pulsante.

## M-22 SOS (pressione prolungata)
Su iPhone (PWA) l'SOS è ridotto (D-71, `02`): solo questo pulsante con l'app aperta, niente tasti del volume né diretta da chi lo manda.

Pulsante SOS: alla pressione parte un anello rosso che si riempie in 2 s con vibrazione leggera (niente vibrazione sulla PWA iPhone). Rilascio prima: annulla, nessun invio. Completato: vibrazione forte, foglio rosso "SOS inviato a team leader e admin. Resta dove sei se puoi." con **Chiama 112** e **Chiudi**. Offline: "SOS in coda: chiama il 112 se è un'emergenza". Senza rete la card mostra anche, subito sotto, **Chiama 112**, che apre il telefono sul 112 senza tenere premuto (D-69 S-5). Quando qualcuno lo segna come gestito, chi l'ha mandato vede "{nome} si sta occupando del tuo SOS." Finché il suo SOS è aperto, sotto il pulsante: "Il tuo SOS è attivo.", chi l'ha accettato per primo e **Chiudi l'SOS** (apre M-22b); se l'ha chiuso un altro, "Chiuso da {nome} alle {ora}" per 24 ore (D-69 S-6). Per chi l'ha mandato l'SOS è silenzioso: sull'APK una vibrazione breve ogni 10 s finché è aperto (D-69). Finché è aperto, con l'app aperta il telefono manda la posizione dal vivo (R-85, D-69 S-8): sotto "Il tuo SOS è attivo." compare "Chi ti aiuta vede dove sei." Sull'APK, con l'app davanti, il telefono manda anche microfono e telecamera posteriore in diretta (D-69 S-9, D-75; i permessi si chiedono quando parte l'SOS) e sotto compare "Chi ti aiuta ti vede e ti sente."; niente si registra.

## M-22b SOS ricevuto (`sos/[sosId]`)
Si apre toccando la notifica `sos` (o `sos_resolved`). Schermata rossa chiara, leggibile in un colpo d'occhio:
- titolo "SOS di {nome}", sotto "Inviato alle {ora}" e, se `delayed`, "arrivato in ritardo" in ambra;
- turno e progetto (nome in codice), team leader;
- posizione: "Precisione {n} m" oppure "Posizione non disponibile"; se la posizione è stata aggiornata dal vivo (D-69 S-8), sotto "Ultima posizione aggiornata {n} secondi fa", che avanza da sola ogni secondo (oltre un minuto "{n} minuti fa"; D-72); pulsante nero **Apri in Mappe** con l'ultima posizione (D-25). Si aggiorna da sola (Realtime);
- se chi l'ha mandato è in diretta (D-69 S-9, D-75) e l'SOS è aperto, per chi non l'ha mandato: card "Diretta" con "Audio e video dal telefono di chi ha mandato l'SOS. Non si registrano." e **Guarda e ascolta** (anche dalla PWA); durante il collegamento "Collegamento alla diretta…", poi il video con l'audio e **Chiudi la diretta**; se non riesce "Diretta non disponibile. Riprova." e di nuovo **Guarda e ascolta**. A SOS chiuso la card sparisce;
- **Chiama {nome}** (apre il telefono sul suo numero) e **Chiama 112**;
- per chi l'ha ricevuto (`sos_alerts`) e finché l'SOS è aperto: **Accetta** e **Rifiuta** → `respond_sos`; dopo la risposta "Hai accettato: chi l'ha mandato sa che arrivi." oppure "Hai rifiutato.", e si può cambiare idea. Chi l'ha mandato e gli admin vedono "Accettato da: {nomi}" in ordine di risposta; nella card SOS di chi l'ha mandato compare "{nome} si sta occupando del tuo SOS." con il primo che ha accettato (D-69 S-2);
- **Chiudi l'SOS** (D-69 S-6) → `resolve_sos`: chi l'ha mandato con la conferma "Chiudere il tuo SOS? Chi l'ha ricevuto viene avvisato che è finito."; admin e TL del turno al suo posto con "Chiudere l'SOS al posto di {nome}? Scrivi il motivo: verrà registrato.", campo **Motivo** (almeno 5 caratteri) e una seconda conferma "Confermi la chiusura? L'SOS risulterà finito per tutti.";
- se già chiuso: card grigia "Chiuso da {nome} alle {ora}" con il motivo, niente pulsante. Si aggiorna in tempo reale (`07`, Realtime);
- a SOS chiuso, per chi l'ha accettato per primo e per gli admin: campo "Cosa è successo e chi l'ha gestito" e **Salva il report** → `report_sos`; il report salvato si vede in una card "Report di {nome}".

---

## Schermate admin sul telefono (sezione admin)

Banner di R-79: nella sezione admin, in cima a ogni scheda, a ogni apertura dell'app, chiudibile con la X fino all'apertura successiva. "Vai agli archivi" apre il pannello (l'archivio si gestisce dal computer).

## M-23 Pianifica
Titolo **Pianifica**. Striscia di giorni (Lun 23 … Dom 29), oggi evidenziato con cerchio nero. **Nuovo turno** (nero) → M-24. Card dei turni del giorno: progetto, chip "{n} avvisi" ambra, orario, "Giulia, Marco + Max · Gestisci ›" → M-03.

## M-24 Editor turno (foglio a tutto schermo; nel pannello è il pannello laterale)
- Titolo "Nuovo turno" / "Modifica turno", **Chiudi**.
- Progetto (select), Giorno, Inizio, Fine (orari; fine ≤ inizio = giorno dopo).
- Interruttore "Turno aperto: finisce quando il VIP ha finito. La fine indicata è la durata presunta."
- Interruttore "Richiede un binomio K9"; se attivo e nessun cane: avviso "Turno K9 senza nessun cane assegnato".
- Note del turno.
- **Operatori**: una riga per ogni profilo attivo con `works_shifts`; checkbox; se selezionato: radio TL, select cane (solo K9; "Senza cane", i cani del pool e, solo per il proprietario, il suo cane "(personale)", D-07); sotto, gli avvisi di R-11 con "!" ambra o "i" grigia.
- Riepilogo: verde "Nessun conflitto. Il turno si può salvare." / ambra "{n} avvisi. Puoi salvare lo stesso: chi forza viene registrato nel log."
- **Salva turno** (nero) oppure **Salva comunque ({n})** (ambra). In modifica anche **Rimuovi turno** (rosso).
- Avvisi ricalcolati con `conflicts()` locale a ogni modifica (debounce 300 ms) e `check_conflicts` prima del salvataggio.

## M-25 Approva
Titolo **Da approvare**.
- Card ferie: "Ferie · {nome}", date e nota, "Ha {n} turni in quei giorni" se serve, **Approva** / **Rifiuta**.
- Card note inviate: "Nota spese · {nome}", totale, "{mese} · {n} spese · inviata {data}", "Apri e decidi ›" → M-26.
- Vuoto: card verde "Tutto approvato".

## M-26 Dettaglio nota spese (decisione)
"‹ Da approvare". Righe con checkbox (tutte spuntate), categoria, importo, "{progetto} · {giorno} · anticipata per il VIP", tocco sulla miniatura → scontrino a tutto schermo (se già archiviato: "Scontrino archiviato nel PDF di {mese}") (URL firmato con `createSignedUrl`, vedi 07). Card totali: Selezionate, Da rimborsare all'operatore, Da fatturare al VIP. Campo "Motivo (obbligatorio se rifiuti)". **Approva {n} spese** / **Rifiuta la nota**. "Le spese senza spunta vengono rifiutate."

## M-27 Ore di oggi
In alto, se ce ne sono, card "Richieste di fine in attesa" (R-30, quando il TL non è in servizio) con **Conferma** / **Non ancora**.
Lista delle timbrature di oggi: nome, ore a destra, "{progetto} · 07:28 → in corso · fuori zona", **Correggi** → modale come R-40 (Entrata, Uscita, "La posizione era corretta", Motivo obbligatorio). Sulla propria timbratura vale D-17.
In fondo, se ce ne sono, i turni di oggi finiti senza nessuna entrata: riga grigia "{progetto} · {orario} · servizio mai aperto" con gli assegnati (`06`, `hours_report` con `never_opened`).

## M-28 Operatori (elenco e scheda)
Elenco: nome, chip Non attivo / K9, "{ruolo} · cane Max · Scheda ›". Scheda (titolo col nome completo, D-64.2 N2): Nome, Cognome, Nome in codice (facoltativo, unico) con "Nell'app: {nome}", Telefono, Operatore K9 (è la certificazione K9: attivarla aggiunge la certificazione, toglierla la toglie e applica R-81 con conferma), Attivo (solo admin, passa da `set-user-active`; non sulla propria scheda né sull'ultimo admin attivo, `LAST_ADMIN`), certificazioni con scadenza (date picker), turni in arrivo, ore timbrate, stato nota spese (solo admin). Salvataggio automatico al cambio campo, toast "Salvato".
