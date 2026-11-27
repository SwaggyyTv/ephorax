# 16 · Decisioni aperte

Domande che il codice non può risolvere da solo. Finché una decisione è aperta, vale il **default** indicato e lo sviluppatore non inventa altro. Quando si decide, scrivi la risposta, la data e chi l'ha presa, e aggiorna il documento collegato.

| # | Domanda | Default fino alla decisione | Documento |
|---|---|---|---|
| D-02 | Distribuzione su iPhone: TestFlight (build valide 90 giorni) o app privata sullo store? Serve l'account Apple Developer (circa 99 $ l'anno). | TestFlight durante lo sviluppo | 14 T-36 |
| D-03 | Distribuzione Android: Google Play (circa 25 $ una tantum, i nuovi account personali possono richiedere un periodo di test con più tester) o APK diretto? | Google Play test interno | 14 T-36 |
| D-04 | Per quanto conservare spese e scontrini? I dati fiscali possono dover restare più dei 18 mesi. | Non si cancellano | 05 R-95, 15 |
| D-05 | Geolocalizzazione dei dipendenti: serve un accordo sindacale o l'autorizzazione dell'Ispettorato (art. 4 Statuto dei lavoratori)? | Da verificare con il consulente prima della produzione | 15 |
| D-06 | Il promemoria parte 4 ore dopo la fine presunta del turno. Confermato? | 4 ore dopo la fine presunta | 05 R-33 |
| D-07 | Il cane personale blocca il cambio turno (segue sempre il proprietario). Va bene, o il subentrante K9 può portare il suo cane? | Blocca | 05 R-62 |
| D-08 | L'operation manager (planner) serve davvero come ruolo separato, o bastano admin e operatori? | Esiste, con i permessi della matrice | 03 |
| D-09 | Se il TL non conferma la fine turno di un operatore, dopo quanto tempo la richiesta passa agli admin? | Mai in automatico: gli admin vedono le richieste nella scheda Ore | 05 R-30 |
| D-10 | Spese senza turno attivo: si può scegliere qualsiasi progetto o solo quelli dove si è lavorato? | Solo progetti dei propri turni degli ultimi 31 giorni | 05 R-72 |
| D-11 | Limite massimo di una singola spesa. | 5.000 € | 04, 05 R-71 |
| D-12 | Doppia autenticazione obbligatoria anche per gli operatori? | No, solo admin e planner | 15 |
| D-13 | Lingua inglese: serve dal primo rilascio? | Sì, con i file i18n completi | 02 |
| D-14 | Il report del servizio va mandato anche al cliente (PDF via email)? | No | 05 R-34 |

## Decisioni prese

- **D-01 Stack** (confermato il 26/11/2026): Expo (React Native) per l'app iPhone e Android, Next.js per il pannello admin, Supabase in regione UE come backend. Sostituisce l'idea iniziale della web app installabile. Dettagli in `02-stack-e-architettura.md`.

Tutte quelle della sezione "Decisioni confermate" del blueprint, più quelle emerse col mockup:

- Il sistema avvisa nei conflitti e non blocca; le forzature vanno nel registro.
- Il cambio turno si applica da solo se i due concordano e il subentrante ha i requisiti.
- Il team leader apre il servizio con la sua prima timbratura; gli altri timbrano dopo.
- La fine turno dell'operatore va confermata dal team leader.
- Il team leader a fine turno trasferisce il ruolo oppure chiude il servizio per tutti (con deselezione).
- Fine turno e fine servizio producono un report (ore lavorate, pause, spese; il servizio anche le note del TL).
- Il TL corregge solo l'errore: "Era sul punto" oppure solo l'ora di arrivo reale.
- La spesa durante un turno attivo (anche in pausa) si collega da sola al turno. Lo scontrino è obbligatorio.
- Con un turno attivo l'app si apre su Timbra, con il pulsante SOS.
- Possono esserci più admin, e un admin può essere anche operatore (selettore Sezione in Altro).
- Il pannello desktop è solo per gli admin (e i planner). Operatori e TL usano solo il telefono.
- Nota spese mensile, con solleciti manuali e automatici.
- Dal Report, aprendo un operatore, il tasto indietro torna al Report.
- Stile: minimal Apple, bianco e grigi caldi, nero come accento, colore solo per gli stati.
