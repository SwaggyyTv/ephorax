# Ephorax · documenti di sviluppo

Questa cartella contiene **tutto** quello che serve per costruire Ephorax. Lo scopo è che lo sviluppo sia esecuzione: ogni decisione è già presa qui, oppure è scritta in `16-decisioni-aperte.md` con un default.

## Come usarli

1. Leggi `01` e `02` una volta, per intero.
2. Apri `14-piano-di-lavoro.md` e fai i ticket **in ordine**, uno alla volta.
3. Ogni ticket dice quali sezioni leggere. Leggi quelle, non improvvisare.
4. Un ticket è finito quando passano i suoi test di `13-test-e-accettazione.md`.
5. Se qualcosa non è scritto o due documenti si contraddicono: **fermati**, aggiungi una riga in `16-decisioni-aperte.md` e chiedi.

## Indice

| File | Contenuto | Quando serve |
|---|---|---|
| [01-visione-e-glossario.md](01-visione-e-glossario.md) | Cos'è, chi lo usa, parole e nomi nel codice | sempre |
| [02-stack-e-architettura.md](02-stack-e-architettura.md) | Tecnologie, cartelle, ambienti, comandi, convenzioni | T-01, sempre |
| [03-ruoli-e-permessi.md](03-ruoli-e-permessi.md) | Ruoli, matrice dei permessi, policy RLS | backend, interfaccia |
| [04-modello-dati.md](04-modello-dati.md) | Schema SQL completo, valori iniziali, dati di esempio | T-02, T-04 |
| [05-regole-di-business.md](05-regole-di-business.md) | Tutte le regole numerate `R-xx` | ogni ticket di logica |
| [06-stati-e-flussi.md](06-stati-e-flussi.md) | Macchine a stati e flussi end-to-end | logica, test |
| [07-api.md](07-api.md) | Funzioni RPC, errori, Edge Functions, Realtime | backend e client |
| [08-schermate-mobile.md](08-schermate-mobile.md) | Ogni schermata dell'app `M-xx`, testi e stati | app mobile |
| [09-schermate-admin.md](09-schermate-admin.md) | Ogni schermata del pannello `A-xx` | pannello admin |
| [10-design-system.md](10-design-system.md) | Colori, tipografia, componenti, adattamento ai dispositivi | interfaccia |
| [11-notifiche-e-job.md](11-notifiche-e-job.md) | Catalogo notifiche, deep link, job pianificati | T-24, T-25 |
| [12-offline-e-posizione.md](12-offline-e-posizione.md) | Coda offline, posizione, orologio | T-16, T-17 |
| [13-test-e-accettazione.md](13-test-e-accettazione.md) | Casi di test `TC-xx` | ogni ticket |
| [14-piano-di-lavoro.md](14-piano-di-lavoro.md) | Ticket `T-xx` in ordine | sempre |
| [15-sicurezza-e-privacy.md](15-sicurezza-e-privacy.md) | Accesso, dati, GDPR, conservazione, backup e ripristino | T-03, T-31b, T-35 |
| [16-decisioni-aperte.md](16-decisioni-aperte.md) | Domande aperte con default, decisioni prese | prima di inventare |
| [17-revisione-architettura.md](17-revisione-architettura.md) | Revisione del 26/11/2026: problemi trovati, priorità, cosa è cambiato | prima di T-02 e T-03 |
| [18-seconda-revisione.md](18-seconda-revisione.md) | Seconda revisione del 27/11/2026: limiti dei piani gratuiti, backup, email, indirizzo della PWA, nuovi casi limite | prima di T-01 e T-08 |

## Riferimenti visivi

- Mockup interattivo: [`../Ephorax Mockup.html`](<../Ephorax Mockup.html>) (aprilo nel browser). Online: https://claude.ai/artifact/Qo3FdCtESZroixan7VzTVv
- Canvas di design (stile, tavole iPhone, Android, Mac/Windows, adattamento): https://claude.ai/artifact/WbqZXy4g8U1V9tWEA82NX6

Il mockup mostra **comportamento e contenuti**. Il canvas mostra **lo stile**. Dove differiscono nello stile, vince il canvas. Dove differiscono nel comportamento, vincono questi documenti.

## Codici usati nei documenti

`R-xx` regola · `M-xx` schermata mobile · `A-xx` schermata admin · `TC-xx` caso di test · `T-xx` ticket · `D-xx` decisione aperta · `F-xx` flusso. Citali nei commenti del codice, nei test e nei commit.
