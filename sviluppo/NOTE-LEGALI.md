# Ephorax · Note per il legale

Raccolta delle funzioni dell'app che trattano dati dei lavoratori, per una verifica legale (Statuto dei lavoratori, art. 4 controlli a distanza; GDPR). Le scelte di sviluppo **non** dipendono da queste note: le funzioni si fanno come deciso da Andrea; qui ci sono le domande da porre.

Aggiornato al 04/12/2026. Ogni punto: **funzione**, cosa fa, **dati** trattati, **domanda** al legale.

---

## 1. Timbratura con posizione

- **Cosa fa.** All'inizio e alla fine del turno, e a ogni pausa, l'app legge la posizione del telefono **solo in quel momento** e la confronta con il punto di servizio (raggio, di solito 150 m). Se l'operatore è fuori zona può timbrare lo stesso; la timbratura viene segnalata al team leader e registrata.
- **Dati.** Coordinate e precisione GPS al momento della timbratura, ora del telefono e del server, eventuale segnalazione "fuori zona". Nessun tracciamento continuo durante il turno.
- **Domande.** La lettura della posizione alla sola timbratura è uno strumento per rendere la prestazione (art. 4 c. 2) o serve accordo sindacale / autorizzazione dell'Ispettorato? Che informativa serve? Per quanto si possono tenere le coordinate (oggi 18 mesi)?

## 2. SOS: posizione, microfono e telecamera in diretta (nuova versione)

- **Cosa fa.** Quando un operatore manda un SOS, chi lo riceve (operatori in servizio, team leader, admin) può **ascoltare il microfono, vedere la telecamera e seguire la posizione precisa in tempo reale** del telefono di chi l'ha mandato, finché chi l'ha mandato non chiude l'SOS. L'SOS si attiva con il pulsante (2 s) o, durante il turno, premendo 4 volte i tasti del volume anche a schermo spento.
- **Dati.** Audio e video dal vivo (oggi non registrati), posizione continua durante l'SOS, chi ha guardato/ascoltato e quando.
- **Domande.** È lecito attivare microfono e telecamera a distanza su iniziativa del lavoratore (l'SOS lo manda lui) per la sua sicurezza? Serve un consenso specifico, un accordo sindacale o basta l'informativa? Bisogna registrare chi ha visto/ascoltato? Si può o si deve registrare audio/video (oggi no)? C'è rischio di riprendere terzi (VIP, passanti) e come va gestito?

## 3. SOS: servizio sempre attivo durante il turno

- **Cosa fa.** Durante il turno l'app tiene attivo un servizio in primo piano Android (notifica fissa "Ephorax: SOS pronto"), che ascolta i tasti del volume per far partire l'SOS anche a telefono in tasca e tiene pronti posizione, microfono e telecamera.
- **Dati.** Nessun dato inviato finché non parte un SOS; il servizio però ha i permessi di posizione, microfono e fotocamera mentre è attivo.
- **Domande.** Un servizio che "potrebbe" usare microfono e posizione durante tutto il turno va dichiarato come strumento di controllo? Basta l'informativa e che si spenga a fine turno?

## 4. SOS: a chi arriva

- **Cosa fa.** L'SOS arriva a **tutti gli operatori in servizio** (anche di altri team e progetti), più team leader e admin; fuori turno arriva anche agli operatori fuori servizio come notifica normale. Ognuno può Accettare o Rifiutare.
- **Dati.** Nome di chi l'ha mandato, posizione, turno, ora; chi ha accettato o rifiutato.
- **Domande.** Si possono condividere nome e posizione di un collega con operatori di altri team? Va registrato chi rifiuta? Un rifiuto può avere conseguenze disciplinari (e quindi serve dirlo nell'informativa)?

## 5. SOS: report finale

- **Cosa fa.** A SOS chiuso chi l'ha accettato per primo scrive un report (cosa è successo, chi l'ha gestito); l'admin può completarlo. Admin e team leader possono chiudere un SOS al posto di chi l'ha mandato con motivo obbligatorio.
- **Dati.** Testo libero sull'accaduto (può contenere dati sanitari o di terzi), persone coinvolte.
- **Domande.** Quanto si conserva il report (gli SOS oggi si cancellano dopo 18 mesi)? Il report può contenere dati sanitari: servono cautele (art. 9 GDPR)? Va conservato più a lungo per eventuali contenziosi o infortuni sul lavoro?

## 6. Note spese con foto degli scontrini (nuovo flusso)

- **Cosa fa.** L'operatore fotografa gli scontrini; durante il mese le spese stanno sul telefono (proposta: con una copia di sicurezza sul server che l'admin non vede fino all'invio). A fine mese l'operatore le invia tutte insieme; il server genera un PDF; l'admin approva o rimuove le righe; il PDF finale va al commercialista. Le foto originali si cancellano dopo l'archiviazione, su conferma dell'admin.
- **Dati.** Foto degli scontrini (possono mostrare luoghi, orari, nomi di terzi, a volte dati del VIP), importi, progetto, collegamento automatico al turno in corso.
- **Domande.** La copia di sicurezza sul server non visibile all'admin prima dell'invio è accettabile? Per quanto vanno tenuti PDF e foto ai fini fiscali (oggi: PDF conservato, foto cancellate dopo l'archivio)? Il PDF va bene come archivio fiscale (D-23)?

## 7. Ore lavorate, straordinari e promemoria

- **Cosa fa.** L'app calcola ore e pause dalle timbrature, manda promemoria se il turno supera la fine presunta, avvisa il team leader delle richieste di fine turno. Gli admin correggono le ore ed esportano il mese per le buste paga.
- **Dati.** Orari di lavoro e pause, correzioni con motivo, chi le ha fatte.
- **Domande.** Il registro di tutte le correzioni (non cancellabile) va bene? I promemoria automatici di straordinario hanno implicazioni (es. prova dello straordinario)?

## 8. Chat

- **Cosa fa.** Canali per progetto, annunci e canale K9; le notifiche mostrano il nome dell'autore ("Rossi M." o il nome in codice).
- **Dati.** Messaggi, autore, ora; cancellati dopo 18 mesi.
- **Domande.** L'azienda può leggere le chat di progetto? Serve dirlo nell'informativa? 18 mesi sono adeguati?

## 9. Nome mostrato e nome in codice

- **Cosa fa.** Ovunque nell'app le persone appaiono come "Cognome + iniziale" o con un nome in codice assegnato dall'admin; i progetti hanno sempre un nome in codice (VIP-A), mai il nome del cliente.
- **Dati.** Nome e cognome, nome in codice.
- **Domande.** La pseudonimizzazione è sufficiente nelle notifiche (che compaiono sullo schermo bloccato)?

## 10. Certificazioni e documenti

- **Cosa fa.** Per ogni operatore si registrano certificazioni (porto d'armi, patente, primo soccorso, K9…) con data di scadenza; l'operatore riceve gli avvisi, gli admin un riepilogo settimanale.
- **Dati.** Tipo e scadenza dei titoli (il porto d'armi è un dato delicato).
- **Domande.** Servono cautele particolari per il porto d'armi? Per quanto si tengono le certificazioni di chi non lavora più con l'azienda?

## 11. Registro delle attività (audit log)

- **Cosa fa.** Ogni azione importante (turni, correzioni, decisioni, SOS gestiti, accessi admin) è registrata con chi l'ha fatta; il registro non si cancella e non contiene coordinate.
- **Domande.** Si può tenere senza scadenza? Va indicato nell'informativa?

## 12. Conservazione e diritti degli interessati

- **Cosa fa.** Dopo 18 mesi si cancellano timbrature, pause, coordinate, SOS e chat (solo dei mesi esportati). Spese e registro restano. È pronta un'esportazione di tutti i dati di una persona (diritto di accesso).
- **Domande.** 18 mesi vanno bene per ogni categoria? Le ore servono più a lungo per obblighi di legge (es. libro unico, 5 anni)? Chi risponde alle richieste di accesso e in quanto tempo?

## 13. Fornitori e trasferimenti

- **Cosa fa.** Database e file su Supabase (UE: produzione a Francoforte, staging in Irlanda); sito su Cloudflare; backup cifrati su Cloudflare R2; notifiche tramite Expo (USA), Google Firebase (Android) e Apple (iPhone); audio/video dell'SOS tramite Cloudflare Realtime (TURN/SFU).
- **Dati.** Tutti i dati dell'app (Supabase); testo delle notifiche (Expo, Google, Apple); flussi audio/video dell'SOS (Cloudflare, non registrati).
- **Domande.** Servono contratti di nomina a responsabile (art. 28) con ciascun fornitore? I trasferimenti verso gli USA (Expo, Google, Apple, Cloudflare) sono coperti dal Data Privacy Framework o servono clausole standard? Il testo delle notifiche deve evitare dati personali?

## 14. Accesso e sicurezza

- **Cosa fa.** Accesso con email e password; gli admin con un secondo fattore (codice). La PWA esce da sola dopo 30 giorni senza aperture.
- **Domande.** Le misure sono adeguate (art. 32)? Serve una procedura scritta per le violazioni di dati (data breach)?
