# Progresso

**Parte:** D · Il codice (B chiusa il 28/11, C chiusa il 28/11)
**Ticket:** T-01…T-08, T-10, T-11, T-13, T-16, T-18 fatti; T-12, T-14, T-15 nel codice, in `fatti` dopo T-26 (D-44, D-46); T-17 nel codice, in `fatti` dopo T-30 e T-33 (D-49); T-19, T-20, T-21 sui rami, T-22 in corso
**Aggiornato:** 2026-12-01

## Ultimo passo fatto
- T-18 (01/12): fine turno e conferma del TL (`0009_end.sql`, M-07, M-09 parziale), reset veloce del DB per gli e2e (0,7 s invece di 135 s). CI verde con Maestro (TC-61 con l'orologio alle 07:50:30, D-52). CI più veloce: Maestro in parallelo al gate, APK in cache.
- T-17 (30/11): coda offline (`0008_offline.sql` con regola 8b, outbox IndexedDB/SQLite, Timbra ottimistica, PWA offline con cache dei file). Unit 22, e2e PWA 3, t17-queue 36 controlli verdi in locale; TC-324 aspetta `send_sos` (T-33) e `add_expense` (T-30). Scelte in D-49.
- T-16 (29/11): `0007_punch.sql` (punch_in, pause, request_end base, R-26, client_ops, Realtime), Timbra M-05 e foglio M-06, posizione (TC-322). Passano t16-punch, t16-breaks, t16-zone, t16-location, e2e t16-timbra. Scelte in D-48. Maestro verde (6/6) dopo D-50 e D-51 (emulatore google_apis, GPS con geo fix, /now aspetta PostgREST).
- T-15 (29/11): telefono I miei turni, scheda turno, Pianifica con editor. Passano TC-308, TC-310, TC-311; TC-309 aspetta la Cronologia (T-26).
- T-14 (29/11): calendario admin (viste, pannello, editor, scorciatoie). Passano TC-304, TC-305, TC-306, TC-307, TC-87. TC-81 e TC-82 aspettano Registro e testi R-90 (T-26, D-46). D-47: TC-87 con `.first()`.
- T-11, T-12, T-13 (29/11): set_dog_status e A-07; Impostazioni con mappa Leaflet; fn_conflicts = conflicts() (TC-296 verde), save_shift, delete_shift. In modifica bloccano solo gli avvisi nuovi (D-45). Test di T-11 e T-12 che aspettano calendario (T-14) e registro (T-26): D-43, D-44.
- T-10 (29/11): 0004 (registro `master.updated` dal trigger, `revoke_user_sessions`), Edge Functions invite-user, set-user-active, reset-mfa; pannello A-05, A-06, A-13 Utenti; telefono M-28, M-20. D-42 decisa da Andrea (test corretti). Resend a chi ha già confermato → email per la password (da confermare). CI: test del ticket solo a mano (`gh workflow run ci.yml --ref t-xx`), in locale con Docker un file alla volta (memoria del PC).
- T-08 (29/11): Web Push con sola Web Crypto (TC-275), PDF pdf-lib 30 scontrini in 77–192 ms (TC-276), TC-279 verde su staging, `backup.yml` + `scripts/backup/` (ripristino provato in locale su progetto vuoto). Pagina `/prova-push` e funzione `t08-push-probe` su staging. **Aspettano Andrea**: TC-277 (iPhone), TC-278 (Firebase/EAS), TC-280 (SMTP Aruba), TC-281 (R2 con carta): passi in `PER-ANDREA.md`. D-40, D-41 da confermare.
- T-07 fatto (29/11): pannello statico (login, MFA con QR, blocco operatori, barra laterale, menu sotto 1024 px), `_headers` e Worker di D-24 per pannello e PWA, `deploy.yml` (main → staging, tag v* → produzione). Staging online: Supabase `ephorax-staging` (hjctzfwgwohsslaoilbx, Irlanda, org BRNDStudio), `ephorax-admin-staging` e `ephorax-app-staging.k9pro.workers.dev`. TC-273 verde su staging. Scelte D-38, D-39 da confermare.
- T-06 fatto (29/11): app mobile (sessione, M-00, M-01, M-01b, schede per ruolo, Altro con Sezione, PWA con manifest, sw.js, _headers, Worker di soli asset). Gate e Maestro verdi (TC-70, 255, 256 su emulatore). Maestro in CI: APK prima dell'emulatore, server di controllo su 127.0.0.1, `adb root` una volta prima dei flussi. Scelte D-33…D-37 da confermare.
- T-05 fatto (28/11): regole pure (time, zone, conflicts), formattatori Europe/Rome, token + tokens.css, it.json (errori 07, notifiche 11, avvisi R-11, stati cane), schemi zod di tutte le RPC. 72 unit verdi. Scelte D-33…D-35 da confermare.
- T-03 e T-04 fatti insieme (28/11; i test di T-03 usano il seed): `0002_rls.sql` (funzioni di supporto, guard_profile_update con LAST_ADMIN, RLS, privilegi, bucket), `0003_rpc.sql` (assert_active_user, assert_admin, shift_history; save_shift/request_leave/decide_leave solo controlli → NOT_IMPLEMENTED fino a T-13/T-20), `seed.sql`, `db:seed-passwords`. 284 pgTAP, TC-207, TC-240, TC-424 verdi.
- T-02 fatto (28/11): `0001_schema.sql` (SQL di docs/04 copiato + `app_now`, `app_today`, trigger di integrità; guard/audit con T-10, archive_on_approve con T-31b). 92 pgTAP e TC-207 verdi in CI. `db:types` formatta con Prettier (la CLI 3 non lo fa).
- Controllare il risultato dei job (`gh run view --json jobs`), non l'uscita di `gh run watch`.
- T-01 fatto (28/11): `packages/config` (ESLint, tsconfig, Prettier), pannello Next.js 16 con `output: 'export'`, app Expo SDK 58 con Expo Router (`web.output: single`, pacchetto `it.k9pro.ephorax`). TC-201, 202, 254 verdi in CI; lint, typecheck e audit ok.
- Parti B e C (28/11): test scritti e letti in CI; `sviluppo/PIANO.md` da `node scripts/piano.mjs` (33 ticket, 350 test).
- CI: Maestro solo su `main` e a mano (minuti).

## Prossimo passo
CI di T-19 (ramo `t-19`, servizio del TL, D-53, CSP della PWA con stili inline). Poi T-20 (`t-20`, ferie, D-54), T-21 (`t-21`, cambio turno, D-55), T-22 (ore e chiusura mese). Regola di Andrea del 01/12: mai aspettare test o CI, si prosegue col ticket dopo.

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
