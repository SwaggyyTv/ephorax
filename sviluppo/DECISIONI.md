# Decisioni tecniche (strumenti, versioni, test)

Scelte di sviluppo che non toccano regole, testi o permessi. Quelle che li toccano vanno in `docs/16`.

## Versioni (RISPOSTE secondo giro, 6: ultime stabili compatibili, stesse librerie)
| Cosa | Docs/02 | Usata | Perché |
|---|---|---|---|
| TypeScript | strict | 6.0.3 | la 7.0 non è ancora supportata da typescript-eslint (peer `<6.1`) |
| Postgres | 15 | 17 (default di `supabase init` e dei nuovi progetti) | i progetti nuovi di Supabase partono con la 17; nessuna differenza per lo schema di 04 |
| Expo | SDK 52 | 58 | ultima stabile |
| Next.js | 15+ | 16 | ultima stabile, `output: 'export'` invariato |
| zod | 3 | 4 | stessa libreria, ultima major |
| ESLint | — | 10 (flat config) | ultima stabile |
| Vitest | — | 5 | ultima stabile |
| Config Supabase | `config.toml` | `config.jsonc` | formato creato da Supabase CLI 3.4 |

## Strumenti di sviluppo e test aggiunti (PROMPT, regola 3)
| Pacchetto | Dove | Perché |
|---|---|---|
| `@types/node`, `globals`, `@eslint/js`, `eslint-config-prettier` | radice | tipi e config ESLint |
| `libpg-query` | radice | parser di Postgres per `pnpm sql:check` (sintassi dei file SQL senza database) |

## Test
- Selezione per ticket: prefisso `tNN-` nel nome del file e `[T-NN]` nel nome del test. Niente `.skip`.
- Stub "non implementato" nei moduli dell'app: servono solo a far compilare i test (PROMPT, Parte B punto 2); i test falliscono per la funzione mancante.
- Test di ID non presenti in `docs/13` sopra TC-200 (es. TC-61a): TC-61 di `docs/13` copre Pausa → Fine turno, ma T-16 chiede solo fino a Riprendi; TC-61a è la parte di TC-61 che T-16 deve far passare.
- TC-203: il catalogo dice "26 tabelle", ma lo SQL di `docs/04` ne crea 28 (con `storage_usage` e `job_runs`). Il test controlla le 28 di `docs/04`, che è la fonte.
- TC-206: "il database ha `app.test_mode = 'on'`" (07 regola 7) si prova con `alter database ... set` dentro la transazione del test. Il test verifica anche che accenderlo solo nella sessione (`set_config`) non basti, perché è proprio il rischio descritto in 17 punto 7.
- Test pgTAP di T-02 con dati propri (id `f0f0…`, email `@test.invalid`), non il seed di T-04: così passano anche prima del seed e non si scontrano con lui.
- `scripts/test-run.mjs`: i controlli di tipo `ci` scritti in Vitest (TC-207) vanno nello strato `integ`, perché leggono il DB locale e devono girare dopo `supabase start`.
- Test pgTAP di T-03 e T-04 sul seed di T-04, come dice `docs/13`: le persone e i turni si trovano per nome e per (progetto, giorno), non per id, così il seed può scegliere i suoi uuid. Gli aiuti (schema `tt`: `uid`, `shift`, `login`, `as_anon`, `try`) sono copiati identici in ogni file e spariscono con il rollback. Conseguenza per il piano (Parte C): i test di T-03 passano solo quando c'è anche il seed di T-04.
- `tt.login` imposta `request.jwt.claims` (sub, role, aal) e il ruolo `authenticated`, come fa PostgREST. Per disattivare un utente nei test si usa `session_replication_role = replica`, così il test non dipende da `guard_profile_update`.
- TC-118: `docs/13` dice "anche Sara con cui non ha turni" per Davide, ma nel seed Davide è con Sara su s5 e s7. Il test controlla che Davide veda tutti i profili e prova la parte "nessun turno in comune" con Luca, che non lavora mai con Sara.
- TC-231: l'insert diretto deve fallire con `42501` (privilegi o RLS, prima dei vincoli); update e delete devono toccare 0 righe oppure fallire con `42501`.
- TC-233: tipo `image/jpeg` e limite di 2 MB sono impostazioni del bucket (`storage.buckets.allowed_mime_types`, `file_size_limit`), che la Storage API applica: il test le legge lì. Percorso, nome uuid ed estensione si provano con le policy su `storage.objects`.
- TC-234 e TC-235: nei test si imposta `storage.allow_delete_query = true`, perché le versioni recenti di Storage bloccano i delete SQL diretti con un trigger e qui si prova la policy, non il trigger.
- Progetto Vitest `integ` (`supabase/tests-integ`) per TC-240: login con `fetch` sull'API di Auth locale, URL e chiavi da `supabase status` (solo stack locale, nessun segreto).
- TC-102 (docs/13) chiede `INVALID_STATE` per `punch_in` su un altro turno quando c'è già una timbratura aperta, mentre l'ordine dei controlli di 07 `punch_in` metterebbe prima `NO_CURRENT_SHIFT` (R-20 punto 1: il turno corrente è quello aperto). Vale il test: in `punch_in` il controllo "nessuna altra timbratura aperta" va prima di quello del turno corrente. Il test non cambia.
- Test pgTAP: aiuti comuni in `supabase/tests/_tt.psql` (incluso con `\ir`, estensione `.psql` perché pg_prove non lo prenda come test). I primi file (T-02…T-04) hanno gli aiuti dentro il file: restano così.

- **TC-416, `export_person.sql`** (Parte B, 28/11/2026). 15 dice solo "query pronta". Contratto scelto per poterla provare: variabile psql `:person` (uuid), risultato in una tabella temporanea `export_person_result(doc jsonb)` con una sezione per tabella; da psql si legge con `select doc from export_person_result`. `sql:check` tratta come vuoto un file incluso che il ticket non ha ancora creato.

- **Firme delle funzioni pure provate dai test** (Parte B, 28/11/2026). 13 nomina `certStatus`, `defaultDogFor`, `notificationContent(kind, payload, platform)`, `auditText`, `totals`, `compressReceipt`, `layoutDay`, `mapsUrl` senza firma. Firme scelte (in `packages/shared/src/domain` e negli stub delle app): date locali `'YYYY-MM-DD'`; `certStatus → 'none'|'valid'|'expiring'|'expired'`; `notificationContent(kind, payload, platform, appUrl?) → { title, body, url }`; `auditText({ action, params, selfDecision? }) → { text, selfDecision }`; `totals(rows) → { reimburseCents, invoiceCents }`; `compressReceipt({ width, height }) → { width, height, quality: 0.7, format: 'jpeg' }` (calcola solo le dimensioni; la compressione la fa `expo-image-manipulator` sul telefono).

- **Test delle Edge Functions** (Parte B, 28/11/2026). Deno 2 (`denoland/setup-deno` in CI; in locale `npx deno@2`), con `supabase/functions/deno.json` (`nodeModulesDir: none`). Import solo di test: `jsr:@std/assert@1`, `npm:jpeg-js@0.4.4` (JPEG di prova per TC-276); `npm:exceljs` e `npm:pdf-lib` sono già nello stack e servono a rileggere i file esportati. Il JWT di prova si firma con il `JWT_SECRET` dello stack locale con `aal1`/`aal2`. `scripts/edge-env-test.mjs` scrive `supabase/functions/.env.test` con valori di prova casuali (VAPID, `PUSH_WEBHOOK_SECRET`) a ogni run. Servizi push finti su `host.docker.internal:8787` (D-30). `supabase/package.json` minimo aggiunto perché il workspace lo elenca.
- **fake-indexeddb** (dev di `apps/mobile`): IndexedDB finto per TC-329.

- **e2e Playwright** (Parte B, 28/11/2026). `@playwright/test` (radice, `apps/admin`, `apps/mobile`), `@axe-core/playwright` (TC-413), `exceljs` come dev di `apps/admin` per leggere l'Excel scaricato (TC-88; è già la libreria di `export-hours`). Aiuti comuni in `e2e-support/`; testID in `packages/shared/src/testids.ts`, chiavi della memoria del browser in `packages/shared/src/storage-keys.ts`. Il colore di stato di un elemento (verde, ambra, rosso) si legge da `data-tone` = `ok` | `warn` | `bad` (TC-68, TC-344), i chip delle certificazioni da `data-status` = esito di `certStatus`, il giorno di oggi del calendario da `data-today`, lo scorrimento della settimana da `data-scroll="week"`.
- **TC-361** (Parte B, 28/11/2026): docs/13 chiede la riga "servizio mai aperto" per s4 in M-27 sabato 28 alle 10:00, ma s4 è di venerdì e M-27 mostra i turni di oggi. Il test sposta s4 a sabato mattina (05:00–08:00 UTC) prima di aprire la schermata: cambia solo i dati di partenza, non cosa si controlla.
- **TC-372** (Parte B, 28/11/2026): la push simulata nel service worker gira con Chromium (`test.use({ browserName: 'chromium' })` dentro lo spec), perché Playwright dà accesso ai service worker solo in Chromium. I link diretti (`/turni/{id}`, `/sos/{id}`) si provano in WebKit come il resto della PWA. Serve `playwright install chromium webkit` in CI.
- **Testi negli e2e** (Parte B, 28/11/2026): `t()` di `e2e-support` accetta il testo già compilato ("Max diventerà un cane del pool…") contro il modello di it.json. Dove docs non dà il testo esatto di un'etichetta o di un pulsante (es. "reinvio invito", "tipo di azione", campi del modale certificazioni) il test cerca con un'espressione regolare sulle parole di docs e non con `t()`.
- **Maestro** (Parte B, 28/11/2026): `scripts/e2e-control.mjs` è un piccolo server per i soli test (CI e prove locali) che l'emulatore raggiunge su `10.0.2.2:8788`: azzera il seed, sposta l'orologio del database e del telefono (`adb shell date`), dà le coordinate dei progetti per `setLocation`, crea i codici TOTP di prova degli admin e applica dati di partenza nominati (niente SQL libero). `test-run.mjs` lo avvia in un processo a parte e passa email e password ai flussi come variabili `MAESTRO_*`, così non finiscono nel log. Sottoflussi comuni in `apps/mobile/e2e/maestro/_lib/`; la foto dello scontrino arriva dalla galleria con `addMedia` (M-14: tieni premuto per la galleria). Le stringhe con espressioni regolari sono tra apici singoli.
- **app.test_mode in locale e in CI** (Parte B, 28/11/2026): nel primo run di CI `t02-app-now` falliva con "permission denied to set parameter app.test_mode", perché in Supabase `postgres` non è superuser. `pnpm db:test-mode` (`scripts/db-test-mode.mjs`) dà a `postgres` il permesso `set` su `app.test_mode` e `app.now` usando `supabase_admin`, solo su un database locale; la CI lo lancia dopo ogni `supabase start`. Non cambia cosa controllano i test. In staging e produzione non si lancia.
- **CI di Maestro** (Parte C, 28/11/2026): il job `maestro` (emulatore Android) gira solo su `main` e con `workflow_dispatch`, non a ogni push, per i minuti del repository privato. Prima di chiudere un ticket con flussi Maestro lo lancio a mano una volta. Vedi `PIANO.md`, CI.
- **T-02, trigger di integrità** (28/11/2026): `0001_schema.sql` è il SQL di docs/04 copiato da uno script, più `app_now()`, `app_today()` (giorno di Roma secondo `app_now()`, per `valid_to` dei binomi) e i trigger `check_cert_expiry`, `sync_is_k9` (con R-81), `fill_break_refs`, `personal_dog_handler`. `guard_profile_update` e `audit_master_data` usano le funzioni di `0002_rls.sql` e arrivano con T-10 (dove 14 li elenca); `archive_on_approve` usa Vault e la Edge Function e arriva con T-31b. `app_now()` legge `app.test_mode` dalle impostazioni del database (`pg_db_role_setting`), non dalla sessione, come chiede TC-206.
- **T-02, CI**: finché `supabase/scripts/seed-passwords.mjs` non esiste (T-04), la CI salta `pnpm db:seed-passwords` invece di fallire.
