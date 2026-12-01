# Progresso

**Parte:** D · Il codice (B chiusa il 28/11, C chiusa il 28/11)
**Ticket:** T-01…T-08, T-10, T-11, T-13, T-16 in `fatti`; T-12, T-14, T-15, T-17 nel codice (D-44, D-46, D-49). T-18 su main. T-19…T-25 fatti nel codice, ognuno sul suo ramo `t-xx` (catena: t-25 contiene tutti i precedenti); merge in ordine dopo la CI di ciascuno.
**Aggiornato:** 2026-12-01

## Ultimo passo fatto
- T-25 (01/12): `0015_jobs.sql` (job_overtime, job_end_request_reminder, job_cert_expiry, job_expense_reminder, job_backup_check, job_cleanup_ops, job_retention, job_storage_usage + pg_cron, spento nel DB di test), riquadro R-33 in Timbra e Servizio. t25-jobs e t35-retention verdi, e2e t25-promemoria 2/2. TC-375 corretto nel soggetto (Sara è admin): D-59, da confermare.
- T-24 (01/12): push (0014_push.sql, funzione `push`, Expo e Web Push, M-21, campanella, Notifiche spente). Passi per le push vere in `PER-ANDREA.md`. D-58.
- T-20…T-23 (30/11–01/12): ferie, cambi turno, ore e chiusura mese, report ed export ore. D-54…D-57.
- T-19 (30/11): servizio del TL. CI rilanciata il 01/12 dopo CSP senza `unsafe-inline` e badge accessibile su Android (TC-64).
- Regole locali: un file di test per volta; `db-fast-reset --full` per rifare la copia del DB (mai `--snapshot` dopo i test); niente due reset insieme.
- Controllare il risultato dei job (`gh run view --json jobs`), non l'uscita di `gh run watch`.

## Prossimo passo
CI di T-19 → merge; poi CI e merge di T-20…T-25 in ordine (ogni ramo prende main prima della CI, `in_corso` di ticket-fatti al suo ticket). Intanto T-26 (Registro e cronologia) su `t-26`.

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
