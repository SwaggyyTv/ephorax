// Parte C: dati scritti a mano del piano (dipendenze e rischi). Il resto di PIANO.md viene da docs/14 e dal catalogo.
// Genera con: node scripts/piano.mjs
export const piano = {
  'T-01': {
    dip: 'nessuna (repository già pronto dalla Parte B).',
    rischi: [
      'TS 6 + ESLint flat config + Expo: verificare subito che `pnpm lint` e `pnpm typecheck` girino con le cartelle `e2e` incluse.',
      '`pnpm audit --audit-level high` può bloccare per una dipendenza di Expo: controllarlo al primo install, prima di scrivere codice.',
    ],
  },
  'T-02': {
    dip: 'T-01. Database solo in CI (niente Docker sul PC): ogni prova SQL passa da un push.',
    rischi: [
      'Senza Docker locale il ciclo è lento: usare `pnpm sql:check` in locale per la sintassi e raggruppare le migrazioni in pochi push.',
      '`app.test_mode`: in Supabase `postgres` non è superuser; `pnpm db:test-mode` (già in CI) dà il permesso. Verificato nel run del 28/11.',
    ],
  },
  'T-03': {
    dip: 'T-02.',
    rischi: [
      'Policy RLS sbagliate passano in silenzio: i 36 pgTAP girano come `authenticated` con `tt.login`; controllare che falliscano davvero prima della policy.',
      'Bucket `receipts`: policy di storage diverse tra CLI locale e cloud; verificarle anche su staging in T-36.',
    ],
  },
  'T-04': {
    dip: 'T-02, T-03. `SEED_PASSWORD` (già default in CI, secret facoltativo).',
    rischi: ['I numeri del mockup (8 turni, 11 timbrature, 6 spese) e gli orari di "adesso" vanno ricontati dalla `seed()` del mockup, non a memoria.'],
  },
  'T-05': {
    dip: 'T-01. Indipendente dal database: si può fare in locale con Vitest.',
    rischi: [
      '`it.json` deve contenere ogni testo citato dai test e2e: dopo T-05 lanciare lo script di controllo dei testi su tutti i test e2e.',
      '`conflicts()` TS deve restare identico a `fn_conflicts` SQL (T-13): scriverlo pensando già ai 10 casi del confronto.',
    ],
  },
  'T-06': {
    dip: 'T-04, T-05. APK in CI con l\'emulatore (Maestro); PWA con Playwright WebKit.',
    rischi: [
      'Expo Router + export web + service worker: verificare subito che `expo export --platform web` produca manifest e SW (TC-202, TC-259).',
      'Maestro sull\'emulatore consuma molti minuti: i primi giri solo con `workflow_dispatch`.',
    ],
  },
  'T-07': {
    dip: 'T-04, T-05. Sottodominio Cloudflare (D-24, già scelto: `k9pro`). Per TC-273: secret Cloudflare e Supabase staging (`PER-ANDREA.md`).',
    rischi: [
      'Next.js `output: \'export\'` vieta middleware e rotte dinamiche: il controllo statico TC-271/t07-static lo verifica a ogni build.',
      'CSP rigida con Leaflet e Supabase Realtime: provarla presto con `pnpm --filter admin preview`.',
    ],
  },
  'T-08': {
    dip: 'T-06, T-07. Accessi: Cloudflare, Expo/EAS, Firebase, SMTP Aruba, R2. Prove di Andrea: TC-277 (iPhone), TC-278 (Android), TC-280 (email).',
    rischi: [
      'Web Push in Deno: se `web-push` non gira, alternativa di 02 (libreria su Web Crypto). TC-275 lo prova contro un servizio finto.',
      'PDF di 30 scontrini sotto 1 s di CPU (TC-276): se fallisce, alternativa di 02/16 prima di T-31b.',
      'Le prove su dispositivo dipendono da Andrea: si preparano qui e si va avanti con T-10…T-23, che non ne dipendono.',
    ],
  },
  'T-10': {
    dip: 'T-03, T-04, T-07. Edge Functions servite in CI (`supabase functions serve`).',
    rischi: ['invite-user deve annullare l\'utente Auth se il profilo fallisce (TC-282): provare il ramo d\'errore, non solo quello buono.'],
  },
  'T-11': { dip: 'T-10.', rischi: ['Cane personale unico per proprietario: vincolo nel database, non solo nel modulo.'] },
  'T-12': {
    dip: 'T-07, T-03.',
    rischi: ['Mappa Leaflet: niente servizi esterni oltre a Supabase e alle tile OSM (CSP). Il test conta le richieste di rete.'],
  },
  'T-13': {
    dip: 'T-05 (`conflicts()`), T-04.',
    rischi: ['SQL e TS devono dare lo stesso risultato sui 10 casi (TC-296): un fuso orario sbagliato rompe solo i turni oltre la mezzanotte.'],
  },
  'T-14': { dip: 'T-13, T-07.', rischi: ['`layoutDay` come nel mockup: confrontarlo con la funzione del mockup sugli stessi eventi.'] },
  'T-15': { dip: 'T-13, T-06.', rischi: ['La gestione deve comparire solo a chi può: provare con operatore, TL e admin.'] },
  'T-16': {
    dip: 'T-13, T-06.',
    rischi: ['Posizione: timeout 8 s e riuso della lettura recente (TC-322). Nei test la posizione è finta: verificarla su un telefono vero in MAN-01.'],
  },
  'T-17': {
    dip: 'T-16.',
    rischi: [
      'Coda offline: ordine, backoff e `failed_ops` sono la parte più delicata; i test unit con lo store in memoria vanno fatti per primi.',
      'IndexedDB su Safari iOS: `navigator.storage.persist` può mancare (TC-329).',
    ],
  },
  'T-18': { dip: 'T-17.', rischi: ['Conferma del TL e app chiusa: la notifica arriva solo con T-24; qui si prova con l\'app aperta.'] },
  'T-19': {
    dip: 'T-18.',
    rischi: ['Tempo reale su due telefoni (TC-343): Realtime e RLS insieme; provarlo presto con due contesti Playwright.'],
  },
  'T-20': { dip: 'T-15, T-14.', rischi: ['Ferie approvate annullate da un admin (TC-89): avviso `leave` in pianificazione.'] },
  'T-21': { dip: 'T-15, T-20.', rischi: ['Cambio con candidati: conflitti e ferie entrano nella lista candidati (R-60…R-65).'] },
  'T-22': { dip: 'T-19.', rischi: ['Mese chiuso: ogni RPC di correzione deve rifiutare; il test TC-37/TC-38 copre i bordi del mese in ora di Roma.'] },
  'T-23': {
    dip: 'T-22. pdf-lib in Edge (vedi esito T-08).',
    rischi: ['Excel di export: struttura verificata con exceljs nel test; i totali in centesimi interi.'],
  },
  'T-24': {
    dip: 'T-08 (esito Web Push e FCM), T-06. Accessi Expo/EAS e Firebase. Prova di Andrea TC-374.',
    rischi: [
      'Service worker e push sulla PWA: in CI solo in Chromium (WebKit non ha push in Playwright), su iPhone vero con TC-374.',
      'Token non validi da cancellare: provato con il servizio finto (TC-366).',
    ],
  },
  'T-25': { dip: 'T-24.', rischi: ['Job con `app_now()`: si fanno girare spostando l\'orologio del database, mai aspettando.'] },
  'T-26': { dip: 'T-10…T-25 (il registro raccoglie le loro azioni).', rischi: ['Ogni azione di R-90 con il suo testo: `auditText` deve coprire tutta la tabella.'] },
  'T-30': {
    dip: 'T-17 (coda), T-06.',
    rischi: ['Compressione dello scontrino nel telefono (niente immagini nelle Edge Functions): 1600 px, qualità 0.7, mese della spesa non dell\'invio.'],
  },
  'T-31': { dip: 'T-30, T-23 (export).', rischi: ['Nessun URL firmato negli export (TC-394).'] },
  'T-31b': {
    dip: 'T-31, T-08 (PDF). Accessi R2 e chiave age, Supabase staging (TC-281, TC-405).',
    rischi: [
      'Cancellazione degli scontrini solo dopo PDF scaricato **e** backup su R2 (TC-107, TC-107b).',
      'In produzione la cancellazione si attiva solo dopo il PDF di prova approvato dal commercialista (D-23): lo chiedo ad Andrea.',
    ],
  },
  'T-32': { dip: 'T-24, T-12 (canali di progetto).', rischi: ['Niente push con il canale aperto: serve sapere quale canale è aperto sul telefono.'] },
  'T-33': {
    dip: 'T-24, T-19.',
    rischi: ['Notifica critica: su Android canale ad alta priorità; su iPhone la PWA non ha notifiche critiche (si verifica in MAN-01).'],
  },
  'T-34': { dip: 'tutti i ticket delle schermate. Prove di Andrea MAN-01…MAN-13.', rischi: ['Le prove manuali richiedono Andrea e più telefoni: preparare la lista con link di staging pronti.'] },
  'T-35': { dip: 'T-26, T-31b.', rischi: ['Conservazione su dati finti vecchi: mai sui dati veri.'] },
  'T-36': {
    dip: 'tutti. Accessi di produzione e il sì di Andrea per ogni passo in produzione (tag `v*`, inviti, link dell\'APK).',
    rischi: [
      'Tutto si prova su staging; i passi di produzione vanno in `CONSEGNA.md` e si fanno solo su richiesta di Andrea.',
      'EAS Build ha build gratuite limitate: una build di staging e una di produzione, non di più.',
    ],
  },
};
