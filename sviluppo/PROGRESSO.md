# Progresso

**Parte:** D · Il codice (B chiusa il 28/11, C chiusa il 28/11)
**Ticket:** T-01…T-08, T-10, T-11, T-13, T-16 in `fatti`; T-12, T-14, T-15, T-17 nel codice (D-44, D-46, D-49). T-18 su main. T-19…T-25 fatti nel codice, ognuno sul suo ramo `t-xx` (catena: t-25 contiene tutti i precedenti); merge in ordine dopo la CI di ciascuno.
**Aggiornato:** 2026-12-07

## Ultimo passo fatto
- 07/12 notte: **S-8 nel servizio SOS** (ramo sos-s8-servizio, in main): posizione dal vivo dallo Shell; a SOS aperto il servizio di S-7 resta acceso anche fuori turno con tipo `specialUse|location` (FOREGROUND_SERVICE_LOCATION, mai ACCESS_BACKGROUND_LOCATION) e notifica "Il tuo SOS è attivo."; in secondo piano letture singole ogni 10 s (expo-location sospende i watch). Provato sull'emulatore (API 34): app in secondo piano, posizione dell'SOS aggiornata a 319 m. Verdi: TC-443, check 48, unit 39, lint, typecheck, PWA t33-sos + t16, Maestro TC-69, TC-71, TC-255, TC-331. D-73 (testo del permesso di posizione) confermata da Andrea l'08/12 e applicata. Nota build locale: dopo `expo prebuild` serve il `sed` di `usesCleartextTraffic` di android-e2e.sh, sennò l'APK non parla con il Supabase locale.
- 07/12 sera: Android in locale (F:\Android: SDK, AVD `ephorax`, JDK 17, Maestro 2.13.0; dettagli nella memoria). La build dell'APK in F:\Ephorax fallisce per i percorsi lunghi di Windows: si compila da una copia di lavoro git in `F:\w` (`git worktree add --detach F:\w <ramo>`, `pnpm install --config.node-linker=hoisted`), con `android/local.properties` che punta a `cmake.dir=F:/Android/Sdk/cmake/3.31.6` (ninja 1.12 con i percorsi lunghi) e `./gradlew assembleRelease` con le variabili di `android-e2e.sh`. APK di `sos-s4-s7` (con main) compilato: **l'app non si chiude più all'avvio** (correzione WorkManager di S-7 ok). Maestro in locale: un flusso per volta (script `maestro-uno-a-uno.mjs` nello scratchpad: avvia il server di controllo :8788, copia i flussi in `.maestro-run/flows` togliendo i `:` dal `name:` perché Maestro ne fa un nome di file e Windows lo rifiuta, lancia `maestro test` per ciascuno). Prima `adb kill-server` e `ADB_LOCAL_TRANSPORT_MAX_PORT=5560` (NTKDaemon ascolta su 5563 e adb vede un finto `emulator-5562` che confonde Maestro). Dopo ogni avvio dell'emulatore serve `adb root` (sennò il server di controllo non sposta l'orologio del telefono e cadono i flussi con le date: TC-66, TC-67, TC-68). Esito 07/12 sera su sos-s4-s7: **Maestro 19/19 verdi** (compreso TC-331), più lint, typecheck, check (45), unit mobile (39), catalogo. **sos-s4-s7 in main** (S-4 Non disturbare, S-7 servizio SOS). Con Chrome chiuso la memoria regge.
- 07/12 (CI ferma, solo test locali): S-8 posizione dal vivo in main (0030_sos_live_position.sql, update_sos_position, src/sos/live.ts, "Posizione aggiornata alle" in M-22b; D-72 da confermare). Verdi in locale: tutti i test DB (933), unit, lint, typecheck, PWA t33-sos ×2 (TC-441, TC-442). holdSos dei test PWA reso stabile. Su Android con app chiusa la posizione dal vivo va collegata al servizio di S-7 quando è in main. pnpm non è nel PATH: per i test locali uno shim `pnpm.cmd` (npx pnpm@9) in una cartella aggiunta al PATH; SEED_PASSWORD/SEED_TOTP_SECRET locali = i valori di prova di ci.yml.
- 04/12 (decisioni di Andrea): in main D-46, D-54, D-61.6, D-59, SOS S-1, S-5, S-2a (Accetta/Rifiuta), S-6 (chiusura con motivo + report), vibrazione ogni 10 s; D-71 (iPhone PWA con SOS ridotto, solo documenti); D-70 (prova di ripristino mensile sul PC di Andrea, scripts/restore-local, TC-437); D-68 (spese: bozze invisibili ad admin e TL, niente solleciti né notifiche, promemoria in app, PDF all'invio e PDF finale, TC-48, TC-392, TC-393, TC-438, TC-439). D-64.2 (nomi: "Cognome N." o nome in codice unico, nome e cognome separati, nome completo solo in A-05/A-06/A-13, M-28 ed export, TC-436). BLOCCO 04/12 sera: GitHub Actions non avvia i job (fatturazione o limite di spesa, probabilmente minuti del mese finiti): serve Andrea. Ramo sos-s4-s7 (S-4, S-7 con notifee + regole R8 per WorkManager) in attesa di CI. Poi SOS nativo S-2b, S-4, S-7, S-8, S-9 (google-services.json solo su expo.dev, PER-ANDREA sezione D; la build di test in CI usa un file finto). TC-331 (Maestro) a volte instabile; TC-371 corretto il 07/12 (notifica di job_overtime finita nella copia del DB).
- 02/12: t-33…t-36 in main (CI di t-36 verde: gate e Maestro). Tutti i 33 ticket in `fatti`. Backup di staging verde con ripristino di prova (TC-281). Resta di T-36 solo la parte con Andrea: produzione, EAS/Firebase, tag v1.0.0. TC-330: causa trovata dalla trace (lo Shell smontava il navigatore → expo-router tornava a "/"), corretta in fix-t17-shell, CI verde.
- T-36 parte locale (01/12, ramo `t-36` da `t-35`): TC-418, TC-421 verdi; TC-420 (aggiornamento APK) con unit e flow Maestro in CI. Il resto aspetta Andrea (PER-ANDREA: produzione, EAS, Firebase, tag). D-67.
- T-35 (01/12, ramo `t-35` da `t-34`): export dei dati di una persona (TC-416) verde; conservazione già verde (t35-retention). Merge in main fatto il 01/12 per t-20…t-31b (CI di main avviata, run 46725512187).
- T-34 (01/12, ramo `t-34` da `t-33`): verdi in locale TC-413 (×3), TC-414 (×3), TC-415 (×2) e di nuovo t15, t21, t31-approva, t32, t33. La lista manuale di 13 è in PER-ANDREA (serve Andrea con i telefoni). D-66.
- T-33 (01/12, ramo `t-33` da `t-32`): SOS. Verdi in locale: t33-sos DB (TC-117, TC-410, TC-411), e2e TC-69, TC-71, TC-412, e di nuovo t06, t16, t17 (card SOS su Timbra e Altro). D-65.
- T-32 (01/12, ramo `t-32` da `t-31b`): chat. Verdi in locale: t32-chat (TC-406…408), t03-rls-tables (TC-56), t21-swap (TC-101), t24-push, e2e TC-409, unit, lint, typecheck. D-64.
- CI 01/12: gate verde su t-20, t-31, t-31b; Maestro rosso su t-31 (emulatore bloccato) e t-31b (TC-61 di T-18, già caduto una volta): rilanciati i job falliti.
- T-31b (01/12, ramo `t-31b` da `t-31`): `0020_archive.sql`, Edge Functions archive-expense-report e purge-receipts, A-10 Archivio, banner R-79 (pannello e app), backup dei file e prova di ripristino. Verdi in locale: DB t31b-archive/t31b-storage/t25-jobs/t31-decide, e2e TC-89b, TC-400 (×2 pannello, ×2 PWA), TC-402, TC-403, TC-404. TC-397/398 (Deno) solo in CI; TC-405 con gli accessi di staging. D-63.
- T-31 (01/12, ramo `t-31` da `t-30`): `0019_expense_decide.sql` (decide/nudge), M-25 card note + M-26 `app/nota-spese.tsx`, A-10 pannello, Edge Function `export-expenses`. Verdi in locale: t31-decide, t31-nudge (anche TC-393 del job), e2e TC-85, TC-396 (×2), TC-395. Il test Deno TC-394 solo in CI (in locale Deno non lancia `pnpm` su Windows). D-62.
- T-30 (01/12, ramo `t-30`): tutti gli e2e verdi (TC-66, TC-67, TC-388, TC-389, TC-390), DB verdi. Override cross-spawn anche qui. D-61.
- RAM (01/12): `.wslconfig` 6 GB + swap 4 GB + dropCache; Studio, Analytics, imgproxy spenti; dopo ogni giro di test `drop_caches` (PROMPT.md). Nuova migrazione = snapshot da rifare con `db-fast-reset --full` prima degli e2e (il primo reset sennò supera i 60 s).
- Giro di verifica T-26 fatto: tutti i test DB verdi fino a T-26, lint e typecheck verdi.
- T-26 (01/12): Registro e cronologia (it.json `audit.text` → `0016_audit_texts.sql` generato, `0017_history.sql`, `auditText`, pagina Registro). Verdi in locale: t26-history, TC-380 (unit), TC-381 (e2e admin), t11, t12, t35-retention. **Da rifare** dopo un `db-fast-reset --full` (il giro si è fermato per memoria bassa del PC): tutti i test DB, t14-calendario (TC-82 con la nuova preparazione), t14-editor, t15-turni, t15-pianifica. D-60.
- T-25 (01/12): `0015_jobs.sql` (job_overtime, job_end_request_reminder, job_cert_expiry, job_expense_reminder, job_backup_check, job_cleanup_ops, job_retention, job_storage_usage + pg_cron, spento nel DB di test), riquadro R-33 in Timbra e Servizio. t25-jobs e t35-retention verdi, e2e t25-promemoria 2/2. TC-375 corretto nel soggetto (Sara è admin): D-59, da confermare.
- T-24 (01/12): push (0014_push.sql, funzione `push`, Expo e Web Push, M-21, campanella, Notifiche spente). Passi per le push vere in `PER-ANDREA.md`. D-58.
- T-20…T-23 (30/11–01/12): ferie, cambi turno, ore e chiusura mese, report ed export ore. D-54…D-57.
- T-19 (30/11): servizio del TL. TC-64 ora verde in CI (etichetta di accessibilità sui badge). CI rossa per un avviso nuovo di `cross-spawn` (pnpm audit): override in package.json, CI rilanciata (run 46605394559); nel giro prima TC-61 di T-18 era caduto (da vedere se instabile).
- Regole locali: un file di test per volta; `db-fast-reset --full` per rifare la copia del DB (mai `--snapshot` dopo i test); niente due reset insieme.
- Controllare il risultato dei job (`gh run view --json jobs`), non l'uscita di `gh run watch`.

## Prossimo passo
(07/12) Tutti i ticket sono in main; D-40…D-67 confermate o decise da Andrea il 04/12. D-23 e D-33…D-39 confermate il 07/12: nessuna decisione aperta. CI ancora ferma per la fatturazione (anche i backup del 05/12 e 06/12 falliti in 5 s): serve Andrea. Intanto si lavora con i test locali (DB, e2e, unit, lint, typecheck); restano fermi Maestro, deploy e backup. CI più parca dal 07/12: niente CI per soli docs/sviluppo/md, test:all solo a mano, prova di avvio dell'APK prima di Maestro. sos-s4-s7 in main dopo Maestro verde in locale (07/12). Prossimo: collegare la posizione dal vivo di S-8 al servizio di S-7 (app chiusa), poi S-2b; S-9 aspetta l'accesso a Cloudflare Realtime. Resta T-36 con Andrea (produzione, EAS/Firebase, tag v1.0.0) e la lista manuale di T-34.

## Ambiente (provato il 2026-11-27, PC Windows 11 di Andrea, F:\Ephorax)
| Cosa | Esito |
|---|---|
| Node | v24.20.0 ok |
| pnpm | `npx pnpm@9` → 9.15.9 ok; `pnpm` non è nel PATH |
| Supabase CLI | `npx supabase` → 3.4.0 ok |
| Deno | `npx deno` → 2.9.6 ok |
| Docker | 29.9.3 ok dal 29/11 (virtualizzazione attivata da Andrea): da provare `supabase start` in locale |
| gh | ok, autenticato (scope workflow); repo privato SwaggyyTv/ephorax |
| Maestro / emulatore | solo in CI |
| psql | non installato: `scripts/psql.mjs` usa quello del container del DB |

Strategia: DB, Edge Functions, e2e, Maestro, EAS in GitHub Actions; in locale lint, typecheck, Vitest, `sql:check`.
Attenzione agli strumenti: in Bash i `\\` dentro gli heredoc diventano `\` e `String.replace` interpreta `$$`: per testi con barre o dollari usare Write o Edit.

## Test
Gate: T-01…T-06 verdi, Maestro compreso. `test:all`: rosso come deve. Catalogo e piano: ok.

## Aspetta Andrea
- Accessi elencati in `PER-ANDREA.md`, quando arriviamo ai ticket che li usano.
