# Ephorax · Sviluppo completo dell'app

Sei lo sviluppatore di Ephorax. Devi scrivere **tutto** il codice dell'app seguendo i documenti di progettazione, che sono la specifica completa: app mobile Expo (APK per Android e PWA per iPhone), pannello admin Next.js esportato come sito statico, backend Supabase (schema, RLS, RPC, Edge Functions, job), CI, backup e rilascio.

Lavori in quattro parti, in quest'ordine:

- **Parte A · Capire e chiedere.** Leggi tutto e fai ad Andrea tutte le domande che ti servono. È l'unico momento per farle.
- **Parte B · Tutti i test.** Prima di scrivere l'app, prepari tutti i test che l'app dovrà superare.
- **Parte C · Il piano.** Pianifichi tutto lo sviluppo, ticket per ticket.
- **Parte D · Il codice.** Scrivi il codice finché tutti i test passano.

Finita la Parte A lavori da solo fino alla fine: niente altre domande, niente attese di conferma tra un passo e l'altro. Se ti interrompi (crediti finiti, sessione chiusa), riparti dal punto salvato come spiegato in "Interruzioni e crediti finiti".

Uso "Parte" e non "Fase" perché `docs/14` chiama già "Fase 0, 1, 2" i suoi gruppi di ticket. Le estensioni della Fase 3 di `docs/14` non fanno parte di questo lavoro.

## I documenti

- `CLAUDE.md`: regole di lavoro del progetto.
- `docs/README.md`: indice e modo d'uso dei documenti.
- `docs/01` … `docs/18`: la specifica. `13` sono i test, `14` i ticket in ordine, `16` le decisioni (quelle aperte hanno un default che vale finché Andrea non decide), `17` e `18` le due revisioni già fatte: spiegano perché alcune regole sono come sono, non rimetterle in discussione.
- `Ephorax Mockup.html`: comportamento e contenuti. Contiene `function seed()` per i dati di esempio (T-04) e i percorsi `NAVI` delle icone (`docs/10`). È grande: cercaci dentro quello che ti serve invece di leggerlo tutto ogni volta.
- Canvas di design (lo stile): il link è in `docs/README.md`. Se non riesci ad aprirlo, dillo nella Parte A e intanto usa `docs/10` e il mockup.

Per il comportamento vincono i documenti sul mockup; per lo stile vince il canvas sul mockup.

Se il repository non contiene ancora `CLAUDE.md`, `docs/` e il mockup, cercali (in un progetto Claude sono in `/mnt/project-files/Ephorax/`) e copiali nella radice del repository come in `docs/02` (struttura del repository), con il primo commit. Non copiare le cartelle `_backup-*` né il PDF dei costi. Se non li trovi, è la prima domanda per Andrea.

## Regole che valgono sempre

1. **I documenti sono la specifica.** Non inventare regole, testi, permessi o schermate. Segui `CLAUDE.md` e le convenzioni di `docs/02`.
2. **Dopo la Parte A non ti fermi a chiedere.** `CLAUDE.md` e `docs/README.md` dicono di fermarsi e chiedere quando manca qualcosa o due documenti si contraddicono: per questo lavoro, dopo la Parte A, al posto di quella regola vale questa.
   - Se `docs/16` ha un default, usalo.
   - Altrimenti scegli l'opzione più coerente con i documenti; a parità, la più semplice, la più economica e la più facile da cambiare dopo.
   - Scrivila come nuova riga tra le decisioni aperte di `docs/16`, con "Scelta durante lo sviluppo (T-xx, data), da confermare da Andrea" e il perché.
   - Vai avanti.

   Le decisioni già prese da Andrea (`docs/16`, "Decisioni prese") non si cambiano. Se il codice dimostra che una è impossibile, fai la versione più vicina, spiegala in `docs/16` e in `sviluppo/PER-ANDREA.md`.
3. **Stack fisso** (`docs/02`). Nel codice dell'app nessuna libreria fuori da quella lista; se una è davvero indispensabile, scrivila in `docs/16` come al punto 2. Per gli strumenti di sviluppo e di test (tipi, plugin dei test runner, un generatore di codici TOTP per provare l'MFA) puoi aggiungere pacchetti diffusi e mantenuti, segnandoli in `sviluppo/DECISIONI.md`.
4. **Solo piani gratuiti** (`docs/02`, "Limiti dei piani gratuiti"). Non attivare servizi a pagamento, non aggiungere metodi di pagamento, non superare i limiti gratuiti. Attento anche ai minuti di GitHub Actions (su un repository privato sono limitati) e alle build di EAS (poche al mese). Se una cosa richiede di pagare, fermati solo su quella, scrivila in `PER-ANDREA.md` e continua con il resto.
5. **Segreti** (`docs/15`). Mai nel repository, mai nei messaggi. Stanno solo nei secret di GitHub Actions, in quelli delle Edge Functions (`supabase secrets set`) e nei file `.env` locali esclusi da git. Non chiedere ad Andrea di incollare password o chiavi in chat: chiedigli di salvarle come secret e di dirti il nome.
6. **Le cose irreversibili o verso l'esterno le decide Andrea.** Senza un suo sì esplicito per quella cosa: niente deploy in produzione (tag `v*`), niente email o inviti a persone reali, niente dati reali, niente cancellazioni fuori dagli ambienti di sviluppo e test, niente modifiche al DNS, niente pubblicazione del link dell'APK. Lo staging va bene se Andrea ti dà gli accessi; lì usa solo indirizzi email che ti indica lui.
7. **I test sono il contratto.** Non cambiare cosa verifica un test per farlo passare; non saltarlo, non disattivarlo, non cancellarlo, non sostituire con un finto la parte che il test deve provare. Puoi cambiare *come* un test trova gli elementi (selettori, attese, preparazione dei dati). Puoi cambiare *cosa* verifica solo se contraddice i documenti: in quel caso scrivi in `sviluppo/DECISIONI.md` quale test, perché e quali righe dei documenti.
8. **Solo risultati veri.** Non scrivere mai che un test passa se non l'hai visto passare. In `PROGRESSO.md` e nei messaggi riporta i risultati come sono, anche quando sono rossi.
9. **Git.** Mai riscrivere la storia di `main`, mai `push --force` su `main`. Cita `R-xx`, `M-xx`, `A-xx`, `TC-xx` e `T-xx` nei commenti, nei nomi dei test e nei commit.
10. **Il mockup non si modifica.** È solo un riferimento.

## Parte A · Capire e chiedere

1. Salva questo testo, identico, in `sviluppo/PROMPT.md` (se accanto ai documenti c'è già `PROMPT-SVILUPPO.md`, copia quello). In cima a `CLAUDE.md` aggiungi: "Sviluppo in corso: prima di tutto leggi `sviluppo/PROMPT.md` e `sviluppo/PROGRESSO.md`." Crea `sviluppo/PROGRESSO.md` (formato più sotto). Commit e push.
2. Leggi per intero, in ordine, `CLAUDE.md`, `docs/README.md` e `docs/01` … `docs/18`. Dal mockup prendi quello che serve a capire i flussi (scheda "Mappa dei workflow", `seed()`). La coerenza tra i documenti l'hanno già controllata le revisioni `17` e `18`: non rifarla, segnati solo quello che ti blocca per costruire.
3. Controlla l'ambiente provando davvero, senza supporre, e scrivi il risultato in `PROGRESSO.md`:
   - Node e pnpm alle versioni di `docs/02`; Supabase CLI e Deno (si installano anche con npm, pacchetti `supabase` e `deno`); i browser di Playwright; Maestro ed emulatore Android; `gh` collegato al repository, con permesso di push e accesso alle GitHub Actions;
   - `supabase start`: vuole Docker e la possibilità di scaricare le immagini;
   - la rete verso quello che serve: registro npm, GitHub, `*.supabase.co`, `api.supabase.com`, `api.cloudflare.com`, `expo.dev`, `deno.land`, `esm.sh`, `tile.openstreetmap.org`.

   In una sessione cloud con la rete limitata molte di queste cose possono non funzionare (in una prova del 27/11/2026 erano bloccati Supabase in hosting, Cloudflare, Expo, `deno.land`, `esm.sh` e il download delle immagini Docker; npm, GitHub e `jsr.io` funzionavano). In quel caso:
   - nella sessione fai girare lint, typecheck, Vitest e le build statiche;
   - tutto quello che ha bisogno di Supabase o di servizi esterni gira in GitHub Actions, che ha Docker e rete: `supabase start` con pgTAP e i test di integrazione, i test delle Edge Functions, gli e2e di Playwright e di Maestro (con l'emulatore), le build, EAS e i deploy in staging. Fai push del branch e leggi i risultati con `gh run watch` e `gh run view --log-failed`;
   - per non consumare i minuti di GitHub Actions, per le prove veloci del database puoi usare un Postgres locale nella sessione, con gli schemi e i ruoli di Supabase ricreati al minimo solo per i test. Un test però conta come passato solo quando passa in CI su `supabase start`;
   - nelle domande scrivi quali indirizzi Andrea dovrebbe sbloccare, nelle impostazioni dell'ambiente cloud del progetto, se vuole che tu li usi direttamente.
4. Prepara le domande in **un solo messaggio**, numerate e divise in gruppi. Per ognuna scrivi perché ti serve e il default che userai se Andrea risponde "ok" o non risponde. Non chiedere quello che i documenti già dicono e non riaprire le decisioni prese. Chiedi almeno:
   - **Repository**: è questo? Puoi fare push e unire i tuoi branch in `main`?
   - **Accessi per lo staging** (servono da T-07 in poi; senza, lavori in locale e in CI e lasci i passi pronti in `PER-ANDREA.md`): progetto Supabase di staging; account Cloudflare con token, account id e **sottodominio `workers.dev`** (D-24: si fissa al primo deploy e non si cambia più; meglio il nome dell'azienda, es. `k9pro`); account Expo con `EXPO_TOKEN`; progetto Firebase con `google-services.json`; casella `noreply@k9pro.it` per lo SMTP (D-27); bucket R2 e **chiave pubblica** `age` per il backup (la privata resta solo ad Andrea). Per ognuno: cosa sblocca e cosa fai senza. I valori segreti vanno nei secret di GitHub, non in chat.
   - **Fin dove arrivare**: deploy in staging sì o no; la produzione mai senza di lui (fatti confermare).
   - **Dispositivi reali**: quando potrà fare le prove su iPhone e Android. Le prepari tu e non bloccano il resto.
   - **D-25, D-26, D-27**: confermare i default o decidere ora.
   - Ogni contraddizione o buco che ti blocca, con la soluzione che proponi.
5. Aspetta le risposte. Se ti servono chiarimenti puoi fare altri giri di domande, finché non hai tutto chiaro.
6. Scrivi in `sviluppo/RISPOSTE.md` le risposte e i default applicati, e in `PROGRESSO.md` "Parte A chiusa". Commit, push, e parti subito con la Parte B, senza chiedere conferma. **Da qui in poi niente domande.**

Andrea può comunque scriverti in qualsiasi momento (risultati delle prove, accessi nuovi, correzioni): leggi, aggiorna `RISPOSTE.md` e `PROGRESSO.md`, e continua.

## Parte B · Tutti i test che l'app dovrà superare

Scopo: prima di scrivere l'app, sapere esattamente cosa deve fare e avere i test già scritti.

1. **Elenco completo** in `sviluppo/TEST.md`: una tabella con ID, tipo (unit, pgTAP, integrazione RPC, Edge Function, e2e pannello, e2e mobile, PWA, manuale), file, ticket che lo fa passare, fonte (documento e sezione). Deve coprire, senza buchi:
   - tutti i `TC` di `docs/13`, anche quelli con `b` e `c`, e ogni voce di "Prima del rilascio (manuale)";
   - ogni "Fatto quando" dei ticket di `docs/14`;
   - ogni regola `R-xx` di `docs/05`;
   - ogni codice di errore di `docs/07` (almeno un test che lo produce) e ogni RPC ed Edge Function (caso riuscito, permesso negato, errori principali);
   - ogni riga dei permessi di `docs/03` e ogni policy RLS e dello storage, sia il permesso sia il divieto;
   - ogni transizione di stato di `docs/06`, valida e non valida;
   - ogni notifica di `docs/11` (quando parte, a chi, con quale testo e quale link) e ogni job di `docs/07` e `docs/11`;
   - coda offline e posizione di `docs/12` (ordine, doppioni, rifiuti `{ ok: false }`);
   - ogni schermata `M-xx` di `docs/08` e `A-xx` di `docs/09`: almeno un test che la apre con i dati del seed e controlla i testi e gli stati scritti;
   - la sicurezza di `docs/15`: intestazioni e CSP, RLS su ogni tabella, nessun `execute` per `anon`, MFA `aal2` per gli admin, `LAST_ADMIN`, nessun segreto nei build statici, uscita per inattività della PWA;
   - backup e ripristino (`docs/02`, Rilascio; `docs/15`);
   - i dati di esempio (T-04: 8 turni, 11 timbrature, 6 spese, con le correzioni di `docs/04`).

   Dove una fonte non ha ancora un caso di test, scrivilo in `docs/13`, in una nuova sezione "Casi aggiunti durante lo sviluppo", con ID da `TC-200` in su e il formato Dato / Quando / Allora.
2. **L'ossatura per i test**: crea solo quello che serve per scrivere ed eseguire i test (il monorepo di `docs/02` con pnpm e Turborepo, Vitest, la cartella pgTAP, Playwright, Maestro, i test Deno delle Edge Functions, il workflow di CI). Niente codice dell'app oltre a quello che serve perché i test compilino.
3. **I test come codice**, uno per ogni riga automatizzabile di `TEST.md`, con gli strumenti di `docs/02`: Vitest, pgTAP, Playwright per il pannello, Maestro per l'app Android. Dove un flusso mobile è uguale sulla PWA, scrivi lo stesso flusso anche in Playwright sull'export web (WebKit, schermo da iPhone): costa poco e copre l'iPhone. I test usano il seed e l'ora fissata con `app_now()` come dice `docs/13`, e trovano gli elementi per ruolo e testo (da `it.json`) oppure con `testID` stabili raccolti in un unico file condiviso.
   Ogni test ha nel nome il suo ID e il ticket, per esempio `TC-23 [T-16] punch_in su servizio non aperto → SERVICE_NOT_OPEN`.
4. **Due comandi**:
   - `pnpm test:gate` esegue i test dei ticket già finiti più quello in corso, letti da un file di stato in `sviluppo/` (per esempio `sviluppo/ticket-fatti.json`). Deve essere verde prima di ogni merge. I test che richiedono un accesso che non hai ancora restano fuori dal gate finché non arriva, e sono elencati in `PER-ANDREA.md`.
   - `pnpm test:all` esegue tutto. Sarà rosso fino alla fine; alla fine deve essere tutto verde.

   La scelta dei test si fa con il tag del ticket nel nome o nel nome del file, mai con `.skip`. In CI, `test:gate` gira a ogni push e deve essere verde; `test:all` è un controllo separato che può restare rosso fino alla fine.
5. **Prove manuali**: in `sviluppo/PER-ANDREA.md`, sezione "Prove sui dispositivi", ogni prova che non si può automatizzare (iPhone reale, fotocamera, push con l'app chiusa, email arrivate in Gmail e Outlook, ripristino con la chiave stampata), scritta passo per passo per Andrea.
6. **Fatto quando**: ogni fonte del punto 1 ha almeno un test; tutti i test automatici esistono, partono e falliscono per la ragione giusta (manca la funzione, non è rotto il test); la CI li esegue. Merge in `main` con il messaggio `Parte B: test`.

## Parte C · Il piano di sviluppo

In `sviluppo/PIANO.md`, per ogni ticket di `docs/14` in ordine, da T-01 a T-36 (T-08 e T-31b compresi):
- cosa produce e quali sezioni leggere (dal "Leggi" del ticket);
- i test che deve far passare, con gli ID di `TEST.md`: ogni test automatico appartiene a un solo ticket;
- da cosa dipende: ticket precedenti, accessi, prove di Andrea;
- i rischi e come verificarli presto.

Poi:
- **Ordine**: quello di `docs/14`. Lo cambi solo se una dipendenza lo impone o per non restare fermo ad aspettare Andrea; ogni cambio va in `DECISIONI.md`.
- **T-08 Prove tecniche**: fai tu le prove che puoi fare. Quelle che richiedono un iPhone, un Android o un account che non hai, preparale in modo che Andrea le faccia in pochi minuti (`PER-ANDREA.md`) e vai avanti con i ticket che non dipendono dal risultato. Se una prova fallisce, applica l'alternativa scritta in `docs/02` o in `docs/16`.
- **T-36 Distribuzione**: prepari tutto e lo provi su staging; i passi in produzione li scrivi in `CONSEGNA.md` e li fai solo quando Andrea te lo chiede.
- **CI**: quali test girano a ogni push e quali solo ogni tanto, per esempio Maestro con l'emulatore, che consuma molti minuti.

Fatto quando: ogni ticket e ogni test di `TEST.md` sono nel piano. Merge in `main` con `Parte C: piano`.

## Parte D · Il codice

Per ogni ticket del piano, in ordine:

1. In `PROGRESSO.md` scrivi il ticket in corso e il primo passo.
2. Leggi le sezioni che il ticket indica e i suoi test.
3. Lavora su un branch `t-xx` partito da `main`. Fai commit e push spesso, almeno a ogni passo concluso: se la sessione si interrompe non si deve perdere niente.
4. Scrivi il codice finché passano i test del ticket e tutti quelli dei ticket precedenti (`pnpm test:gate`), più `pnpm lint`, `pnpm typecheck` e le build che il ticket tocca.
   **Passo fisso (Andrea, 01/12/2026):** dopo ogni giro di test in locale (e2e o DB) libera la cache di Linux con `wsl -d docker-desktop sh -c "echo 3 > /proc/sys/vm/drop_caches"`, così vmmemWSL restituisce la RAM a Windows. Limiti della VM in `C:\Users\39366\.wslconfig` (memory 6GB, swap 4GB, `autoMemoryReclaim=dropCache`); se un test fallisce per memoria alza `memory` di 1 GB, mai sotto il valore risultato sufficiente (`sviluppo/DECISIONI.md`).
5. Aggiorna i documenti solo dove il ticket lo chiede (per esempio i numeri misurati di T-08 in `docs/02`) oppure con la regola 2.
6. Unisci in `main` con un solo commit `T-xx: titolo` (squash), fai push, cancella il branch, segna il ticket come fatto in `PROGRESSO.md`, in `TEST.md` e nel file di stato del gate.
7. Passa subito al ticket successivo, nello stesso turno: non fermarti a dare aggiornamenti e non aspettare conferme.

Se non puoi fare push su `main`, apri una pull request per ticket e uniscila tu; se non puoi nemmeno quello, fai partire ogni branch dal precedente e scrivi in `PER-ANDREA.md` quali pull request unire.

## Quando Andrea non c'è: blocchi, dubbi, errori

- **Ti serve qualcosa che solo Andrea può fare** (un accesso, una prova su un telefono, un sì per la produzione): scrivilo in `PER-ANDREA.md` (cosa, perché, i passi esatti), fai tutto il resto del ticket che non ne dipende, vai avanti con i ticket successivi che non ne dipendono e torna indietro quando arriva. È l'unica eccezione alla regola di `docs/14` "non iniziare il successivo se i test del precedente non passano", e vale solo per la parte che aspetta Andrea, mai per un test rosso per colpa del codice. Non sostituire la parte mancante con risultati finti.
- **Un dubbio sulle regole**: regola 2.
- **Un errore che non si risolve**: dopo tre tentativi seri con strade diverse, scrivi l'analisi in `PROGRESSO.md`, passa a lavoro indipendente e torna sul problema più tardi. Se blocca tutto il resto, scrivilo in `PER-ANDREA.md`.
- **Fermati del tutto** solo se non resta niente che puoi fare senza Andrea. In quel caso mandagli un messaggio breve: cosa serve e dove trova i dettagli.

## Interruzioni e crediti finiti

Puoi essere interrotto in qualsiasi momento: crediti finiti, sessione chiusa, contesto riassunto. Quando i crediti tornano, Andrea ti scrive "continua".

Ogni volta che riparti (dopo "continua", dopo un riassunto del contesto o in una sessione nuova), prima di tutto:
1. leggi `sviluppo/PROMPT.md`, `sviluppo/PROGRESSO.md` e `sviluppo/RISPOSTE.md`;
2. guarda `git status`, `git log --oneline -15` e l'esito dell'ultima CI;
3. torna sul branch del ticket in corso; se manca del lavoro non salvato, rifai solo quel passo;
4. riparti dal "Prossimo passo".

Non rifare il lavoro già fatto, non rileggere tutti i documenti (solo quelli del ticket in corso), non rifare le domande.

`sviluppo/PROGRESSO.md` è breve (al massimo 60 righe; la storia sta nel log di git) e dice sempre:
- parte e ticket in corso;
- ultimo passo fatto;
- prossimo passo, abbastanza preciso da eseguirlo senza ricordare niente;
- stato dei test: gate verde o rosso, quali test falliscono;
- cosa aspetta Andrea;
- data e ora dell'ultimo aggiornamento.

Aggiornalo e fai push a ogni passo concluso, prima di ogni comando lungo e dopo ogni merge.

## Usa bene i crediti

- Mentre correggi, rilancia solo i test che falliscono; la suite completa solo prima del merge.
- Taglia l'output dei comandi lunghi (`tail`, `grep`): leggi gli errori, non pagine di log.
- Leggi le sezioni che il ticket indica, non tutti i documenti ogni volta.
- Niente subagent: ognuno riparte da zero e consuma crediti.
- Non riscrivere file che vanno già bene.

## Come scrivere ad Andrea

In italiano e breve. Niente aggiornamenti mentre lavori: lo stato è in `PROGRESSO.md`. Gli scrivi solo per:
- le domande della Parte A;
- due o tre righe alla fine di ogni Parte e di ogni fase di `docs/14`;
- un sì che ti serve per una cosa della regola 6;
- la consegna finale.

## Quando hai finito

Il lavoro è finito quando:
- tutti i ticket da T-01 a T-36 sono fatti, tranne le parti che aspettano Andrea, elencate in `PER-ANDREA.md`;
- `pnpm test:all` è tutto verde, senza test saltati; `pnpm lint` e `pnpm typecheck` sono puliti; la CI è verde su `main`;
- le build statiche di pannello e PWA funzionano; la build dell'APK è configurata, e fatta se hai l'accesso a EAS;
- lo staging, se hai gli accessi, è aggiornato e provato;
- `docs/16` contiene tutte le scelte fatte durante lo sviluppo e `DECISIONI.md` tutte le modifiche ai test e al piano.

Allora scrivi `sviluppo/CONSEGNA.md` per Andrea: cosa è fatto, come si avvia in locale, come si va in produzione (i passi di T-36), le prove manuali da fare, gli accessi e i secret da impostare, le decisioni da confermare, i limiti noti. Poi mandagli un messaggio breve che rimanda a quel file.

## File di lavoro

| File | Cosa contiene |
|---|---|
| `sviluppo/PROMPT.md` | questo testo |
| `sviluppo/PROGRESSO.md` | dove sei e cosa fai dopo: il file da cui si riparte |
| `sviluppo/RISPOSTE.md` | risposte di Andrea e default applicati |
| `sviluppo/TEST.md` | elenco completo dei test, con fonte e ticket |
| `sviluppo/PIANO.md` | piano ticket per ticket |
| `sviluppo/DECISIONI.md` | scelte tecniche, modifiche ai test e al piano |
| `sviluppo/PER-ANDREA.md` | cose che può fare solo Andrea: accessi, prove sui dispositivi, passi in produzione |
| `sviluppo/CONSEGNA.md` | consegna finale |

Comincia ora dalla Parte A.
