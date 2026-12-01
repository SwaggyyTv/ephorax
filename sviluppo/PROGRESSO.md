# Progresso

**Parte:** D · Il codice (B chiusa il 28/11, C chiusa il 28/11)
**Ticket:** T-01…T-08, T-10, T-11, T-13, T-16 in `fatti`; T-12, T-14, T-15, T-17 nel codice (D-44, D-46, D-49). T-18 su main. T-19…T-25 fatti nel codice, ognuno sul suo ramo `t-xx` (catena: t-25 contiene tutti i precedenti); merge in ordine dopo la CI di ciascuno.
**Aggiornato:** 2026-12-01

## Ultimo passo fatto
- T-30 (01/12, ramo `t-30`): `0018_expenses.sql`, schermata Spese (M-13/14/15), scontrino in coda, La mia nota spese in Altro. Verdi: t30-expenses, t30-reports, t03-storage, unit TC-387, e2e TC-67, TC-388, TC-389. **Da rifare** (fermati per memoria bassa): e2e TC-66 (il foglio non si chiudeva: scontrino in coda ora ArrayBuffer invece di Blob) e TC-390. Playwright va lanciato con `SEED_PASSWORD` nell'ambiente, altrimenti rifà il reset completo e fallisce. D-61.
- Giro di verifica T-26 fatto: tutti i test DB verdi fino a T-26, lint e typecheck verdi.
- T-26 (01/12): Registro e cronologia (it.json `audit.text` → `0016_audit_texts.sql` generato, `0017_history.sql`, `auditText`, pagina Registro). Verdi in locale: t26-history, TC-380 (unit), TC-381 (e2e admin), t11, t12, t35-retention. **Da rifare** dopo un `db-fast-reset --full` (il giro si è fermato per memoria bassa del PC): tutti i test DB, t14-calendario (TC-82 con la nuova preparazione), t14-editor, t15-turni, t15-pianifica. D-60.
- T-25 (01/12): `0015_jobs.sql` (job_overtime, job_end_request_reminder, job_cert_expiry, job_expense_reminder, job_backup_check, job_cleanup_ops, job_retention, job_storage_usage + pg_cron, spento nel DB di test), riquadro R-33 in Timbra e Servizio. t25-jobs e t35-retention verdi, e2e t25-promemoria 2/2. TC-375 corretto nel soggetto (Sara è admin): D-59, da confermare.
- T-24 (01/12): push (0014_push.sql, funzione `push`, Expo e Web Push, M-21, campanella, Notifiche spente). Passi per le push vere in `PER-ANDREA.md`. D-58.
- T-20…T-23 (30/11–01/12): ferie, cambi turno, ore e chiusura mese, report ed export ore. D-54…D-57.
- T-19 (30/11): servizio del TL. TC-64 ora verde in CI (etichetta di accessibilità sui badge). CI rossa per un avviso nuovo di `cross-spawn` (pnpm audit): override in package.json, CI rilanciata (run 46605394559); nel giro prima TC-61 di T-18 era caduto (da vedere se instabile).
- Regole locali: un file di test per volta; `db-fast-reset --full` per rifare la copia del DB (mai `--snapshot` dopo i test); niente due reset insieme.
- Controllare il risultato dei job (`gh run view --json jobs`), non l'uscita di `gh run watch`.

## Prossimo passo
CI di T-19 (run 46605394559) → merge; poi CI e merge di T-20…T-26 in ordine. T-30: rifare TC-66 e TC-390 in locale, poi T-31.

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
